    // ───────────────────────────────────────────────
    // Reliable transaction SEND path (priority fee + rebroadcast).
    //
    // WHY: X1 (like Solana) will silently DROP a valid, simulated-OK tx when
    // the network is busy if it (a) carries no priority fee, so it loses the
    // fee auction, and/or (b) is broadcast only once, so a single dropped
    // packet loses it forever. Both were true of every send in this app, which
    // is why withdrawals were "confirming out" without the funds ever moving.
    //
    // This helper fixes both for EVERY signed action that routes through it:
    //   1. Attaches a ComputeBudget priority fee so the tx is worth including.
    //   2. Prefers signTransaction (so WE hold the signed bytes) and then
    //      re-broadcasts the exact same signed tx every few seconds until it
    //      confirms or its blockhash expires. Wallets that only expose
    //      signAndSendTransaction still work — they just don't get rebroadcast.
    //
    // Pair the returned signature with confirmWithFallback() for confirmation.
    // ───────────────────────────────────────────────

    // Priority fee knobs. Total extra cost ≈ price × limit / 1e6 lamports.
    // 50000 µLamports/CU × 200000 CU = 10,000 lamports = 0.00001 XNT — tiny,
    // but enough to win inclusion under load. Bump PRIORITY_FEE_MICROLAMPORTS
    // if X1 gets congested and txs still lag.
    const PRIORITY_FEE_MICROLAMPORTS   = 50000;
    const PRIORITY_COMPUTE_UNIT_LIMIT  = 200000;
    const COMPUTE_BUDGET_PROGRAM_ID    = 'ComputeBudget111111111111111111111111111111';

    // Dynamic priority fee: start at the floor, then adjust to what's actually
    // landing on-chain right now (getRecentPrioritizationFees). Cached briefly so
    // a burst of signed actions doesn't hammer the RPC, and clamped so we never
    // drop below a sane floor or wildly overpay. Falls back to the floor if the
    // RPC doesn't support the call.
    const PRIORITY_FEE_FLOOR_MICROLAMPORTS = PRIORITY_FEE_MICROLAMPORTS; // never below this
    const PRIORITY_FEE_CEIL_MICROLAMPORTS  = 1000000; // never above this (0.0002 XNT @ 200k CU)
    const PRIORITY_FEE_TTL_MS              = 15000;    // reuse a fetched value for 15s
    let _dynamicPriorityFee   = PRIORITY_FEE_MICROLAMPORTS;
    let _priorityFeeFetchedAt = 0;

    async function refreshPriorityFee(connection) {
      try {
        if (!connection || typeof connection.getRecentPrioritizationFees !== 'function') {
          return _dynamicPriorityFee;
        }
        const now = Date.now();
        if (now - _priorityFeeFetchedAt < PRIORITY_FEE_TTL_MS) return _dynamicPriorityFee;
        _priorityFeeFetchedAt = now;
        const fees = await connection.getRecentPrioritizationFees();
        if (Array.isArray(fees) && fees.length) {
          const vals = fees
            .map(f => Number(f && f.prioritizationFee) || 0)
            .sort((a, b) => a - b);
          // 75th percentile of recent fees + 20% headroom, clamped to [floor, ceil].
          const idx = Math.min(vals.length - 1, Math.floor(vals.length * 0.75));
          let fee = Math.ceil((vals[idx] || 0) * 1.2);
          fee = Math.max(PRIORITY_FEE_FLOOR_MICROLAMPORTS, Math.min(PRIORITY_FEE_CEIL_MICROLAMPORTS, fee));
          _dynamicPriorityFee = fee;
        }
      } catch (e) {
        console.warn('refreshPriorityFee: using floor —', e && e.message ? e.message : e);
      }
      return _dynamicPriorityFee;
    }

    // Prepend a compute-unit-limit + priority-fee instruction to a tx.
    // No-ops safely if ComputeBudgetProgram is unavailable or already added.
    // CRITICAL: never mutate a transaction that already carries a signature —
    // adding an instruction after signing invalidates that signature and the
    // network rejects it with "signature verification failure". Transactions
    // that are partialSign'd with an extra keypair (create-stake, split) must
    // therefore call addPriorityFee BEFORE they partialSign; this guard makes a
    // later call from signSendTx a safe no-op for them.
    function addPriorityFee(transaction) {
      try {
        const { ComputeBudgetProgram } = solanaWeb3;
        if (!ComputeBudgetProgram || !transaction || typeof transaction.add !== 'function') {
          return transaction;
        }
        const alreadySigned = Array.isArray(transaction.signatures) &&
          transaction.signatures.some(s => s && s.signature);
        if (alreadySigned) return transaction;
        const already = (transaction.instructions || []).some(ix =>
          ix && ix.programId && ix.programId.toString() === COMPUTE_BUDGET_PROGRAM_ID);
        if (already) return transaction;
        transaction.add(
          ComputeBudgetProgram.setComputeUnitLimit({ units: PRIORITY_COMPUTE_UNIT_LIMIT }),
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: _dynamicPriorityFee })
        );
      } catch (e) {
        console.warn('addPriorityFee: could not attach priority fee:', e);
      }
      return transaction;
    }

    // Normalize the many shapes a wallet may return for a signature.
    function normalizeSignature(sig) {
      if (!sig) return sig;
      if (typeof sig === 'string') return sig;
      if (sig.signature) return sig.signature;
      return String(sig);
    }

    // First signature of a signed transaction (64 bytes) as the base58 string explorers use.
    function signatureOf(signedTx) {
      const bytes = signedTx && signedTx.signature;
      if (!bytes || bytes.length !== 64) return null;
      const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
      let n = 0n, out = '';
      for (const b of bytes) n = n * 256n + BigInt(b);
      while (n > 0n) { out = ABC[Number(n % 58n)] + out; n /= 58n; }
      for (const b of bytes) { if (b !== 0) break; out = '1' + out; }
      return out;
    }

    // Build a link to a transaction on the X1 block explorer.
    const EXPLORER_TX_BASE = 'https://explorer.x1.xyz/tx/';
    function explorerTxUrl(signature) {
      return EXPLORER_TX_BASE + encodeURIComponent(normalizeSignature(signature));
    }

    // Shared renderer for the transaction status boxes in every action modal.
    // Sets the message as TEXT (never HTML, so on-chain/user strings can't inject
    // markup) and, when a signature is supplied, appends a real "View on X1
    // Explorer" link built as a DOM node — handy for verifying a tx after a
    // "may still have gone through" timeout, or just checking a success.
    function renderTxMessage(elId, message, type, signature) {
      const el = document.getElementById(elId);
      if (!el) return;
      el.textContent = message;
      el.className = 'send-message ' + type;
      el.style.display = 'block';
      const sig = signature ? normalizeSignature(signature) : null;
      if (sig) {
        el.appendChild(document.createElement('br'));
        const a = document.createElement('a');
        a.href = explorerTxUrl(sig);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'tx-explorer-link';
        a.textContent = 'View on X1 Explorer ↗';
        el.appendChild(a);
      }
    }

    // Fire-and-forget rebroadcast loop for an already-signed raw tx. Re-sends
    // the identical bytes every 2.5s (up to ~50s) and stops early once the
    // signature is seen confirmed/finalized. Re-sending an already-landed tx is
    // a harmless no-op, so there's no risk of double-spend.
    function startRebroadcast(connection, rawTx, signature) {
      if (!rawTx || !signature) return;
      let ticks = 0;
      const tick = async () => {
        if (ticks++ >= 20) return;
        try {
          const st = await connection.getSignatureStatus(signature);
          const cs = st && st.value ? st.value.confirmationStatus : null;
          if (cs === 'confirmed' || cs === 'finalized') return; // landed — stop
        } catch (e) { /* status check failed; keep trying to send */ }
        try {
          await connection.sendRawTransaction(rawTx, { skipPreflight: true, maxRetries: 5 });
        } catch (e) { /* transient send error; keep looping */ }
        setTimeout(tick, 2500);
      };
      setTimeout(tick, 2500);
    }

    // Sign + send a transaction with priority fee and rebroadcast, returning
    // the signature string. The tx must already have recentBlockhash + feePayer
    // set by the caller. Throws on wallet rejection or a real send/preflight
    // error (so callers' existing catch blocks still work).
    async function signSendTx(connection, transaction) {
      await assertNoUnconfirmedTx(connection);   // never a second one while the first may still land
      await refreshPriorityFee(connection);
      addPriorityFee(transaction);
      const provider = connectedWallet && connectedWallet.provider;
      if (!provider) throw new Error('Wallet not connected properly');

      let signature = null;
      let rawTx = null;

      if (provider.signTransaction) {
        // Preferred path: we hold the signed bytes, so we can rebroadcast and
        // we know the blockhash the wallet signed matches what we'll confirm.
        const signed = await provider.signTransaction(transaction);
        rawTx = signed.serialize();
        try {
          signature = await connection.sendRawTransaction(rawTx, {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
            maxRetries: 5
          });
        } catch (e) {
          // The RPC answered with an error (preflight, bad blockhash, …): it was not sent.
          // Anything else (connection lost, 502, …) leaves that open, so go on to the
          // confirmation step, which finds out, instead of calling it failed.
          const answered = solanaWeb3.SendTransactionError && e instanceof solanaWeb3.SendTransactionError;
          const sig = answered ? null : signatureOf(signed);
          if (!sig) throw e;
          console.warn('No answer from the RPC while sending; checking the chain instead:', e);
          signature = sig;
        }
      } else {
        // Wallet only supports signAndSendTransaction: it controls sending, so
        // no manual rebroadcast, but the priority fee still applies.
        const result = await provider.signAndSendTransaction(transaction);
        signature = (result && result.signature) ? result.signature : result;
      }

      signature = normalizeSignature(signature);
      startRebroadcast(connection, rawTx, signature);
      return signature;
    }


    // ───────────────────────────────────────────────
    // Transaction confirmation, shared by every action modal.
    //
    // confirmTransaction giving up (block height exceeded, lost connection, …) is NOT proof of
    // failure: the transaction may have landed. Only an on-chain error is. So there are three ends:
    //   landed          confirmWithFallback returns and the flow shows its success
    //   failed          confirmWithFallback throws (on-chain error, or never processed and no longer able to be)
    //   not known yet   the modal says so, links the explorer, and its button becomes "Check Status".
    //                   The flow stays parked in confirmWithFallback until a check finds one of the other two,
    //                   so nobody is offered "Send" again while the first one can still land.
    // A modal that is closed and opened again resets its button; assertNoUnconfirmedTx (called by
    // signSendTx) refuses to send anything from the moment of sending until the transaction is settled.
    // ───────────────────────────────────────────────
    let _unconfirmedTx = null;   // { signature, lastValidBlockHeight } or null

    function txError(message, signature) {
      const e = new Error(message);
      e.signature = signature;   // the flows link it to the explorer
      return e;
    }
    const neverProcessed = (sig) => txError('the network never processed it and no longer can. Nothing changed on-chain, so it is safe to try again.', sig);
    const onChainFailure = (sig, err) => txError('the network processed it but it failed on-chain: ' + JSON.stringify(err), sig);

    // 'landed' | 'pending' | 'expired' | { err }. Throws when the RPC does not answer.
    // "expired" needs the FINALIZED height past the blockhash's last valid block, read before the
    // signature: from then on no block that could hold the transaction is still missing. The margin
    // covers an RPC node behind the load balancer that lags a little.
    const EXPIRY_MARGIN_BLOCKS = 32;
    async function lookupTx(connection, tx) {
      const height = await connection.getBlockHeight('finalized');
      const st = await connection.getSignatureStatus(tx.signature, { searchTransactionHistory: true });
      const v = st && st.value ? st.value : null;
      if (v && v.err) return { err: v.err };
      if (v && (v.confirmationStatus === 'confirmed' || v.confirmationStatus === 'finalized')) return 'landed';
      return !v && height > tx.lastValidBlockHeight + EXPIRY_MARGIN_BLOCKS ? 'expired' : 'pending';
    }

    async function assertNoUnconfirmedTx(connection) {
      const tx = _unconfirmedTx;
      if (!tx) return;
      let state;
      try { state = await lookupTx(connection, tx); }
      catch (e) { throw txError('not sent, because an earlier transaction is still unconfirmed and the network cannot be reached to check it. Please try again in a minute.', tx.signature); }
      if (state === 'pending') throw txError('not sent, because an earlier transaction is still unconfirmed and may yet go through. Please try again in a minute.', tx.signature);
      _unconfirmedTx = null;
      if (state === 'landed') throw txError('not sent, because your earlier transaction did go through after all. Check the result first; if you still want to send another one, press the button again.', tx.signature);
      // failed or never processed: nothing in the way
    }

    // Wait for `signature`. ui = { btn, show }: the modal's confirm button and its show…Message().
    async function confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, ui) {
      const tx = _unconfirmedTx = { signature, lastValidBlockHeight };
      const settled = () => { if (_unconfirmedTx === tx) _unconfirmedTx = null; };
      let failure = null;
      try {
        const confirmation = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');
        failure = confirmation && confirmation.value ? confirmation.value.err : null;
        settled();
        if (!failure) return;
      } catch (e) {
        console.warn('Confirmation gave up, checking the chain:', e);
      }
      if (failure) throw onChainFailure(signature, failure);

      // One look at the chain: { landed } | { error } | { pending } | { unreachable }
      const look = async () => {
        let state = null;
        try { state = await lookupTx(connection, tx); } catch (e) { console.warn('Status check failed:', e); return { unreachable: true }; }
        if (state === 'pending') return { pending: true };
        settled();
        if (state === 'landed') return { landed: true };
        return { error: state === 'expired' ? neverProcessed(signature) : onChainFailure(signature, state.err) };
      };

      // ~30 s: long enough for the last valid block to be finalized, which usually settles it.
      for (let attempt = 0; attempt < 14; attempt++) {
        await new Promise(r => setTimeout(r, 2000));
        const r = await look();
        if (r.landed) return;
        if (r.error) throw r.error;
      }

      await new Promise((resolve, reject) => {
        const { btn, show } = ui, retry = btn.onclick;
        const ask = (text) => { btn.disabled = false; btn.textContent = 'Check Status'; show(text, 'info', signature); };
        const check = async () => {
          btn.disabled = true;
          btn.textContent = 'Checking...';
          const r = await look();
          if (btn.onclick !== check) return;   // the modal was opened again meanwhile
          if (r.landed || r.error) { btn.onclick = retry; return r.landed ? resolve() : reject(r.error); }
          ask(r.pending ? 'Still not confirmed. It may yet go through, so please do not send it again. Check once more in a minute.'
                        : 'The network cannot be reached right now, so it is still unknown whether this went through. Please do not send it again; check once more in a minute.');
        };
        btn.onclick = check;
        ask('Not confirmed in time. Your transaction may still have gone through, so please do not send it again yet. Press "Check Status" to look it up on-chain.');
      });
    }

    async function confirmCreateStake() {
      const amountInput = document.getElementById('createStakeAmountInput');
      const amount = parseFloat(amountInput.value);
      
      if (!amount || amount <= 0) {
        showCreateStakeMessage('Please enter a valid amount.', 'error');
        return;
      }
      
      const stakeLamports = Math.floor(amount * 1000000000);
      const rentLamports = await fetchRentExemptLamports(STAKE_ACCOUNT_SPACE);   // the new account's rent (core.js)
      const totalRequired = stakeLamports + rentLamports + 5000; // stake + rent + fee
      
      if (totalRequired > createStakeWalletBalanceLamports) {
        showCreateStakeMessage('Insufficient balance for stake amount plus rent and fees.', 'error');
        return;
      }
      
      const btn = document.getElementById('createStakeConfirmBtn');
      
      try {
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        
        showCreateStakeMessage('Creating stake account...', 'info');
        
        const { Connection, PublicKey, Transaction, Keypair, StakeProgram } = solanaWeb3;
        
        const connection = new Connection(RPC_URL, 'confirmed');
        const fromPubkey = new PublicKey(walletPublicKey);
        const votePubkey = new PublicKey(currentManageValidator.voteAccount);
        
        // Log for debugging
        console.log('Creating stake with authorities set to:', walletPublicKey);
        console.log('fromPubkey:', fromPubkey.toString());
        console.log('votePubkey:', votePubkey.toString());
        console.log('stakeLamports:', stakeLamports);
        
        // Generate a new keypair for the stake account
        const stakeAccount = Keypair.generate();
        console.log('New stake account:', stakeAccount.publicKey.toString());
        
        // Calculate total lamports needed (stake amount + rent)
        const totalLamports = stakeLamports + rentLamports;
        
        // Get recent blockhash
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
        console.log('Got blockhash:', blockhash);
        
        // StakeProgram.createAccount returns a Transaction object
        const createAccountTx = StakeProgram.createAccount({
          fromPubkey: fromPubkey,
          stakePubkey: stakeAccount.publicKey,
          authorized: {
            staker: fromPubkey,
            withdrawer: fromPubkey
          },
          lockup: {
            unixTimestamp: 0,
            epoch: 0,
            custodian: fromPubkey
          },
          lamports: totalLamports
        });
        
        // Delegate stake to validator
        const delegateTx = StakeProgram.delegate({
          stakePubkey: stakeAccount.publicKey,
          authorizedPubkey: fromPubkey,
          votePubkey: votePubkey
        });
        
        // Build transaction - extract instructions from the returned transactions
        const transaction = new Transaction();
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = fromPubkey;
        
        // Add instructions from createAccount (may be Transaction or have instructions array)
        if (createAccountTx.instructions) {
          createAccountTx.instructions.forEach(ix => transaction.add(ix));
        } else {
          transaction.add(createAccountTx);
        }
        
        // Add instructions from delegate
        if (delegateTx.instructions) {
          delegateTx.instructions.forEach(ix => transaction.add(ix));
        } else {
          transaction.add(delegateTx);
        }
        
        console.log('Transaction built with', transaction.instructions.length, 'instructions');
        
        // Attach the priority fee BEFORE partialSign — adding instructions after
        // signing would invalidate the stake account's signature.
        await refreshPriorityFee(connection);
        addPriorityFee(transaction);
        
        // The stake account keypair needs to sign
        transaction.partialSign(stakeAccount);
        console.log('Partially signed with stake account');
        
        btn.textContent = 'Awaiting Wallet Approval...';
        showCreateStakeMessage('Please approve the transaction in your wallet...', 'info');
        
        // Sign with wallet and send
        if (connectedWallet && connectedWallet.provider) {
          let signature;
          
          signature = await signSendTx(connection, transaction);
          
          btn.textContent = 'Confirming...';
          showCreateStakeMessage('Transaction sent! Waiting for confirmation...', 'info');
          
          // Wait for confirmation
          await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showCreateStakeMessage });
          
          btn.textContent = 'Success!';
          btn.onclick = closeCreateStakeModal;
          btn.disabled = false;
          document.getElementById('createStakeCancelBtn').textContent = 'Close';
          showCreateStakeMessage(`Stake created and delegated! Account: ${stakeAccount.publicKey.toString().slice(0, 12)}... Signature: ${String(signature).slice(0, 16)}...`, 'success', signature);
          
          // Refresh balances and stake accounts after a delay (but don't auto-close modal)
          setTimeout(() => {
            fetchCreateStakeWalletBalance();
            // Refresh the stake accounts list in the Manage Validator modal
            if (currentManageValidator && currentManageValidator.voteAccount) {
              fetchStakeAccounts(currentManageValidator.voteAccount);
            }
          }, 3000);
          
        } else {
          throw new Error('Wallet not connected properly');
        }
        
      } catch (e) {
        console.error('Create stake error:', e);
        
        btn.disabled = false;
        btn.textContent = 'Create & Delegate Stake';
        
        if (e.message && (e.message.includes('User rejected') || e.message.includes('rejected'))) {
          showCreateStakeMessage('Transaction cancelled by user.', 'error');
        } else if (e.message && e.message.includes('Plugin Closed')) {
          showCreateStakeMessage('Wallet closed unexpectedly. Please try again.', 'error');
        } else {
          showCreateStakeMessage(`Transaction failed: ${e.message || 'Unknown error'}`, 'error', e.signature);
        }
      }
    }

    function showCreateStakeMessage(message, type, signature) {
      renderTxMessage('createStakeMessage', message, type, signature);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // AUTHORITY-CHANGE SAFETY NET (audit 2026-11-17 #4)
    // Handing a stake account's or a vote account's WITHDRAW authority to an
    // address nobody holds the key for loses the funds for good, and the old
    // flow sent the transaction on one click for any valid base58 string.
    // Now: (1) the new address is refused outright when it cannot be a wallet
    // — the account itself, the validator's vote account, a program / sysvar
    // id, an address without a private key (off the ed25519 curve), or, after
    // an on-chain lookup, a program or any account owned by a program; and
    // (2) a confirmation modal shows the full address and what is at stake and
    // only unlocks after its last 6 characters are typed. Multisig vaults and
    // other program-derived authorities are deliberately not supported here —
    // that is a job for the CLI.
    // ═══════════════════════════════════════════════════════════════════════
    const SYSTEM_PROGRAM_ID = '11111111111111111111111111111111';
    const NEVER_AN_AUTHORITY = {
      '11111111111111111111111111111111': 'the System Program',
      'Stake11111111111111111111111111111111111111': 'the Stake Program',
      'Vote111111111111111111111111111111111111111': 'the Vote Program',
      'Config1111111111111111111111111111111111111': 'the Config Program',
      'StakeConfig11111111111111111111111111111111': 'the Stake Config account',
      'ComputeBudget111111111111111111111111111111': 'the Compute Budget Program',
      'AddressLookupTab1e1111111111111111111111111': 'the Address Lookup Table Program',
      'BPFLoaderUpgradeab1e11111111111111111111111': 'a program loader',
      'BPFLoader2111111111111111111111111111111111': 'a program loader',
      'BPFLoader1111111111111111111111111111111111': 'a program loader',
      'NativeLoader1111111111111111111111111111111': 'a program loader',
      'Ed25519SigVerify111111111111111111111111111': 'a signature-verification program',
      'KeccakSecp256k11111111111111111111111111111': 'a signature-verification program',
      'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'the Token Program',
      'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb': 'the Token-2022 Program',
      'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'the Associated Token Program',
      'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr': 'the Memo Program',
      '1nc1nerator11111111111111111111111111111111': 'the incinerator (a burn address)',
      'Va1idator1nfo111111111111111111111111111111': 'the validator-info config key',
    };
    // Why `address` cannot become an authority, or null when nothing speaks
    // against it. ctx = { current, forbidden: [{ address, label }] }.
    function authorityAddressProblem(address, ctx) {
      const v = String(address == null ? '' : address).trim();
      if (!isValidPubkey(v)) return 'That is not a valid address.';
      if (ctx && ctx.current && v === ctx.current) return 'That is already the current authority.';
      for (const f of ((ctx && ctx.forbidden) || [])) {
        if (f && f.address && v === f.address) return 'That is ' + f.label + ', not a wallet. Nobody could ever sign with it.';
      }
      const known = NEVER_AN_AUTHORITY[v] || (/^Sysvar/.test(v) ? 'a system variable account' : null);
      if (known) return 'That is ' + known + ', not a wallet. Nobody holds a key for it.';
      if (typeof solanaWeb3 === 'undefined') return 'The wallet library is still loading. Try again in a moment.';
      try {
        if (!solanaWeb3.PublicKey.isOnCurve(new solanaWeb3.PublicKey(v).toBytes())) {
          return 'That address has no private key (it is a program-derived address, not a wallet). To hand authority to a multisig or another program, use the CLI.';
        }
      } catch (e) { return 'That is not a valid address.'; }
      return null;
    }
    // What the chain knows about the address: { exists, lamports, executable,
    // owner }, or null when the RPC cannot answer.
    async function authorityAccountFacts(address) {
      try {
        const r = await rpcCall('getAccountInfo', [address, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }]);
        const v = r && r.value;
        return v ? { exists: true, lamports: Number(v.lamports) || 0, executable: !!v.executable, owner: v.owner } : { exists: false, lamports: 0, executable: false, owner: null };
      } catch (e) { return null; }
    }
    function authorityFactsProblem(facts) {
      if (!facts || !facts.exists) return null;
      if (facts.executable) return 'That address is a program, not a wallet. Nobody holds a key for it.';
      if (facts.owner === 'Stake11111111111111111111111111111111111111') return 'That address is a stake account, not a wallet.';
      if (facts.owner === 'Vote111111111111111111111111111111111111111') return 'That address is a vote account, not a wallet.';
      if (facts.owner && facts.owner !== SYSTEM_PROGRAM_ID) return 'That address is an account owned by a program, not a wallet.';
      return null;
    }

    // The confirmation modal (#authorityDangerModal).
    // o = { title, lead, accountLabel, account, amountNote, next, onProceed(next) }
    let _authorityDanger = null;
    function openAuthorityDangerModal(o) {
      const tail = o.next.slice(-6);
      const d = _authorityDanger = { next: o.next, tail, onProceed: o.onProceed, checked: false, blocked: false };
      document.getElementById('authorityDangerTitle').textContent = '⚠️ ' + o.title;
      document.getElementById('authorityDangerLead').innerHTML = o.lead;
      document.getElementById('authorityDangerAccountLabel').textContent = o.accountLabel + ':';
      document.getElementById('authorityDangerAccount').textContent = o.account;
      document.getElementById('authorityDangerAmount').textContent = o.amountNote || '';
      document.getElementById('authorityDangerNew').innerHTML = escHtml(o.next.slice(0, -6)) + '<b class="authority-danger-tail">' + escHtml(tail) + '</b>';
      const facts = document.getElementById('authorityDangerFacts');
      facts.textContent = 'Looking the address up on chain…';
      facts.className = 'address-note';
      const input = document.getElementById('authorityDangerInput');
      input.value = ''; input.disabled = false;
      document.getElementById('authorityDangerBtn').disabled = true;
      document.getElementById('authorityDangerModal').style.display = 'flex';
      authorityAccountFacts(o.next).then((f) => {
        if (_authorityDanger !== d) return;                // closed or reopened meanwhile
        const problem = authorityFactsProblem(f);
        d.checked = true;
        if (problem) {
          d.blocked = true;
          facts.textContent = '⛔ ' + problem + ' This change is not allowed here.';
          facts.className = 'address-note authority-danger-blocked';
          input.disabled = true;
        } else if (!f) {
          facts.textContent = 'Could not look this address up on chain right now. Check it against your own record with extra care.';
        } else if (!f.exists) {
          facts.textContent = 'This address holds no XNT and has never been used on chain. A brand-new wallet looks like this, and so does a mistyped address.';
        } else {
          facts.textContent = 'On chain: a wallet holding ' + formatNumber(lamportsToXNT(f.lamports), 4) + ' XNT.';
        }
        validateAuthorityDangerInput();
      });
    }
    function closeAuthorityDangerModal() {
      document.getElementById('authorityDangerModal').style.display = 'none';
      _authorityDanger = null;
    }
    function validateAuthorityDangerInput() {
      const d = _authorityDanger;
      const typed = document.getElementById('authorityDangerInput').value.trim();
      document.getElementById('authorityDangerBtn').disabled = !(d && d.checked && !d.blocked && typed === d.tail);
    }
    async function proceedWithAuthorityChange() {
      const d = _authorityDanger;
      if (!d || !d.checked || d.blocked) return;
      if (document.getElementById('authorityDangerInput').value.trim() !== d.tail) return;
      closeAuthorityDangerModal();
      await d.onProceed(d.next);
    }

    // Track current stake for authority changes
    let currentAuthorityStake = null;

    function initiateSetWithdrawAuthority() {
      if (!walletPublicKey) {
        showWalletRequired('set withdraw authority');
        return;
      }
      
      // Get selected stake account
      const stakeIndex = parseInt(selectedAccountType.replace('stake-', ''));
      const stake = stakeAccounts[stakeIndex];
      
      if (!stake) {
        alert('Please select a stake account first.');
        return;
      }
      
      currentAuthorityStake = stake;
      const withdrawer = stake.data.meta?.authorized?.withdrawer;
      
      // Populate modal
      document.getElementById('setWithdrawStakeAddress').textContent = stake.pubkey;
      document.getElementById('setWithdrawStakeCopyBtn').innerHTML = getCopyButtonHtml(stake.pubkey);
      document.getElementById('setWithdrawCurrentAuthority').textContent = withdrawer || 'Unknown';
      if (withdrawer) {
        document.getElementById('setWithdrawCurrentCopyBtn').innerHTML = getCopyButtonHtml(withdrawer);
      }
      document.getElementById('setWithdrawNewAuthority').value = '';
      document.getElementById('setWithdrawAuthorityMessage').style.display = 'none';
      document.getElementById('setWithdrawAuthorityBtn').disabled = true;
      document.getElementById('setWithdrawAuthorityBtn').textContent = 'Set New Authority';
      document.getElementById('setWithdrawAuthorityBtn').onclick = confirmSetWithdrawAuthority;
      document.getElementById('setWithdrawAuthorityCancelBtn').textContent = 'Cancel';
      
      // Check authority
      if (withdrawer && withdrawer !== walletPublicKey) {
        document.getElementById('withdrawAuthorityWarning2').style.display = 'flex';
        document.getElementById('setWithdrawAuthorityBtn').disabled = true;
      } else {
        document.getElementById('withdrawAuthorityWarning2').style.display = 'none';
      }
      
      // Show modal
      document.getElementById('setWithdrawAuthorityModal').style.display = 'flex';
    }

    function closeSetWithdrawAuthorityModal() {
      document.getElementById('setWithdrawAuthorityModal').style.display = 'none';
      currentAuthorityStake = null;
    }

    // Why this address cannot become the stake's withdraw authority (null = acceptable).
    function stakeWithdrawAuthorityProblem(newAuthority, stake) {
      return authorityAddressProblem(newAuthority, {
        current: stake?.data?.meta?.authorized?.withdrawer,
        forbidden: [
          { address: stake?.pubkey, label: 'the stake account itself' },
          { address: stake?.data?.stake?.delegation?.voter, label: "the validator's vote account" },
          { address: currentManageValidator?.voteAccount, label: "the validator's vote account" },
        ],
      });
    }

    function validateWithdrawAuthorityInput() {
      const newAuthority = document.getElementById('setWithdrawNewAuthority').value.trim();
      const btn = document.getElementById('setWithdrawAuthorityBtn');
      const withdrawer = currentAuthorityStake?.data.meta?.authorized?.withdrawer;
      
      // A real base58 pubkey that can be a wallet (see authorityAddressProblem)
      const problem = stakeWithdrawAuthorityProblem(newAuthority, currentAuthorityStake);
      btn.disabled = !(!problem && withdrawer === walletPublicKey);
      // Say why a complete address is refused; stay quiet while it is still being typed
      if (problem && isValidPubkey(newAuthority)) showSetWithdrawAuthorityMessage(problem, 'error');
      else document.getElementById('setWithdrawAuthorityMessage').style.display = 'none';
    }

    // Step 1 (the modal's button): check the address, then ask for the typed confirmation.
    async function confirmSetWithdrawAuthority() {
      const newAuthority = document.getElementById('setWithdrawNewAuthority').value.trim();
      const stake = currentAuthorityStake;
      
      if (!newAuthority || !stake) {
        showSetWithdrawAuthorityMessage('Please enter a valid public key.', 'error');
        return;
      }

      const problem = stakeWithdrawAuthorityProblem(newAuthority, stake);
      if (problem) {
        showSetWithdrawAuthorityMessage(problem + ' Double-check the public key — this action is irreversible.', 'error');
        return;
      }

      openAuthorityDangerModal({
        title: 'Confirm the new withdraw authority',
        lead: 'You are about to hand the <strong>withdraw authority</strong> of this stake account to another address.',
        accountLabel: 'Stake account',
        account: stake.pubkey,
        amountNote: formatNumber(lamportsToXNT(stake.lamports || 0), 4) + ' XNT in this account',
        next: newAuthority,
        onProceed: (next) => executeSetWithdrawAuthority(next, stake.pubkey),
      });
    }

    // Step 2 (after the typed confirmation): build and send the transaction.
    async function executeSetWithdrawAuthority(newAuthority, stakePubkeyAtConfirm) {
      if (!currentAuthorityStake || currentAuthorityStake.pubkey !== stakePubkeyAtConfirm) return;   // the modal moved on meanwhile
      const problem = stakeWithdrawAuthorityProblem(newAuthority, currentAuthorityStake);
      if (problem) {
        showSetWithdrawAuthorityMessage(problem, 'error');
        return;
      }
      
      try {
        const btn = document.getElementById('setWithdrawAuthorityBtn');
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        
        showSetWithdrawAuthorityMessage('Setting new withdraw authority...', 'info');
        
        const { Connection, PublicKey, Transaction, StakeProgram } = solanaWeb3;
        
        const connection = new Connection(RPC_URL, 'confirmed');
        const stakePubkey = new PublicKey(currentAuthorityStake.pubkey);
        const authorizedPubkey = new PublicKey(walletPublicKey);
        const newAuthorizedPubkey = new PublicKey(newAuthority);
        
        // Create authorize instruction
        const authorizeInstruction = StakeProgram.authorize({
          stakePubkey: stakePubkey,
          authorizedPubkey: authorizedPubkey,
          newAuthorizedPubkey: newAuthorizedPubkey,
          stakeAuthorizationType: { index: 1 } // 1 = Withdrawer
        });
        
        const transaction = new Transaction().add(authorizeInstruction);
        
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('finalized');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = authorizedPubkey;
        
        btn.textContent = 'Awaiting Wallet Approval...';
        showSetWithdrawAuthorityMessage('Please approve the transaction in your wallet...', 'info');
        
        if (connectedWallet && connectedWallet.provider) {
          let signature;
          
          signature = await signSendTx(connection, transaction);
          
          btn.textContent = 'Confirming...';
          showSetWithdrawAuthorityMessage('Transaction sent! Waiting for confirmation...', 'info');
          
          await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showSetWithdrawAuthorityMessage });
          
          btn.textContent = 'Success!';
          btn.onclick = closeSetWithdrawAuthorityModal;
          btn.disabled = false;
          document.getElementById('setWithdrawAuthorityCancelBtn').textContent = 'Close';
          showSetWithdrawAuthorityMessage(`Withdraw authority updated! Signature: ${signature.slice(0, 20)}...`, 'success', signature);
          
          // Remember current selection
          const currentSelection = selectedAccountType;
          
          // Refresh stake accounts and re-select to update details (but don't auto-close modal)
          setTimeout(async () => {
            if (currentManageValidator && currentManageValidator.voteAccount) {
              await fetchStakeAccounts(currentManageValidator.voteAccount);
              // Re-select the stake account to refresh the details panel
              setTimeout(() => {
                if (currentSelection && currentSelection.startsWith('stake-')) {
                  selectAccount(currentSelection);
                }
              }, 200);
            }
          }, 2000);
          
        } else {
          throw new Error('Wallet not connected');
        }
        
      } catch (e) {
        console.error('Set withdraw authority error:', e);
        const btn = document.getElementById('setWithdrawAuthorityBtn');
        btn.disabled = false;
        btn.textContent = 'Set New Authority';
        
        if (e.message?.includes('User rejected') || e.message?.includes('cancelled')) {
          showSetWithdrawAuthorityMessage('Transaction cancelled by user.', 'error');
        } else {
          showSetWithdrawAuthorityMessage(`Error: ${e.message || 'Transaction failed'}`, 'error', e.signature);
        }
      }
    }

    function showSetWithdrawAuthorityMessage(message, type, signature) {
      renderTxMessage('setWithdrawAuthorityMessage', message, type, signature);
    }

    function initiateSetStakeAuthority() {
      if (!walletPublicKey) {
        showWalletRequired('set stake authority');
        return;
      }
      
      // Get selected stake account
      const stakeIndex = parseInt(selectedAccountType.replace('stake-', ''));
      const stake = stakeAccounts[stakeIndex];
      
      if (!stake) {
        alert('Please select a stake account first.');
        return;
      }
      
      currentAuthorityStake = stake;
      const staker = stake.data.meta?.authorized?.staker;
      
      // Populate modal
      document.getElementById('setStakerStakeAddress').textContent = stake.pubkey;
      document.getElementById('setStakerStakeCopyBtn').innerHTML = getCopyButtonHtml(stake.pubkey);
      document.getElementById('setStakerCurrentAuthority').textContent = staker || 'Unknown';
      if (staker) {
        document.getElementById('setStakerCurrentCopyBtn').innerHTML = getCopyButtonHtml(staker);
      }
      document.getElementById('setStakerNewAuthority').value = '';
      document.getElementById('setStakeAuthorityMessage').style.display = 'none';
      document.getElementById('setStakeAuthorityBtn').disabled = true;
      document.getElementById('setStakeAuthorityBtn').textContent = 'Set New Authority';
      document.getElementById('setStakeAuthorityBtn').onclick = confirmSetStakeAuthority;
      document.getElementById('setStakeAuthorityCancelBtn').textContent = 'Cancel';
      
      // Check authority
      if (staker && staker !== walletPublicKey) {
        document.getElementById('stakeAuthorityWarning2').style.display = 'flex';
        document.getElementById('setStakeAuthorityBtn').disabled = true;
      } else {
        document.getElementById('stakeAuthorityWarning2').style.display = 'none';
      }
      
      // Show modal
      document.getElementById('setStakeAuthorityModal').style.display = 'flex';
    }

    function closeSetStakeAuthorityModal() {
      document.getElementById('setStakeAuthorityModal').style.display = 'none';
      currentAuthorityStake = null;
    }

    function validateStakeAuthorityInput() {
      const newAuthority = document.getElementById('setStakerNewAuthority').value.trim();
      const btn = document.getElementById('setStakeAuthorityBtn');
      const staker = currentAuthorityStake?.data.meta?.authorized?.staker;
      
      if (isValidPubkey(newAuthority) && staker === walletPublicKey) {
        btn.disabled = false;
      } else {
        btn.disabled = true;
      }
    }

    async function confirmSetStakeAuthority() {
      const newAuthority = document.getElementById('setStakerNewAuthority').value.trim();
      
      if (!newAuthority || !currentAuthorityStake) {
        showSetStakeAuthorityMessage('Please enter a valid public key.', 'error');
        return;
      }

      if (!isValidPubkey(newAuthority)) {
        showSetStakeAuthorityMessage('That is not a valid address. Double-check the public key — this action is irreversible.', 'error');
        return;
      }
      
      try {
        const btn = document.getElementById('setStakeAuthorityBtn');
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        
        showSetStakeAuthorityMessage('Setting new stake authority...', 'info');
        
        const { Connection, PublicKey, Transaction, StakeProgram } = solanaWeb3;
        
        const connection = new Connection(RPC_URL, 'confirmed');
        const stakePubkey = new PublicKey(currentAuthorityStake.pubkey);
        const authorizedPubkey = new PublicKey(walletPublicKey);
        const newAuthorizedPubkey = new PublicKey(newAuthority);
        
        // Create authorize instruction
        const authorizeInstruction = StakeProgram.authorize({
          stakePubkey: stakePubkey,
          authorizedPubkey: authorizedPubkey,
          newAuthorizedPubkey: newAuthorizedPubkey,
          stakeAuthorizationType: { index: 0 } // 0 = Staker
        });
        
        const transaction = new Transaction().add(authorizeInstruction);
        
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('finalized');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = authorizedPubkey;
        
        btn.textContent = 'Awaiting Wallet Approval...';
        showSetStakeAuthorityMessage('Please approve the transaction in your wallet...', 'info');
        
        if (connectedWallet && connectedWallet.provider) {
          let signature;
          
          signature = await signSendTx(connection, transaction);
          
          btn.textContent = 'Confirming...';
          showSetStakeAuthorityMessage('Transaction sent! Waiting for confirmation...', 'info');
          
          await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showSetStakeAuthorityMessage });
          
          btn.textContent = 'Success!';
          btn.onclick = closeSetStakeAuthorityModal;
          btn.disabled = false;
          document.getElementById('setStakeAuthorityCancelBtn').textContent = 'Close';
          showSetStakeAuthorityMessage(`Stake authority updated! Signature: ${signature.slice(0, 20)}...`, 'success', signature);
          
          // Remember current selection
          const currentSelection = selectedAccountType;
          
          // Refresh stake accounts and re-select to update details (but don't auto-close modal)
          setTimeout(async () => {
            if (currentManageValidator && currentManageValidator.voteAccount) {
              await fetchStakeAccounts(currentManageValidator.voteAccount);
              // Re-select the stake account to refresh the details panel
              setTimeout(() => {
                if (currentSelection && currentSelection.startsWith('stake-')) {
                  selectAccount(currentSelection);
                }
              }, 200);
            }
          }, 2000);
          
        } else {
          throw new Error('Wallet not connected');
        }
        
      } catch (e) {
        console.error('Set stake authority error:', e);
        const btn = document.getElementById('setStakeAuthorityBtn');
        btn.disabled = false;
        btn.textContent = 'Set New Authority';
        
        if (e.message?.includes('User rejected') || e.message?.includes('cancelled')) {
          showSetStakeAuthorityMessage('Transaction cancelled by user.', 'error');
        } else {
          showSetStakeAuthorityMessage(`Error: ${e.message || 'Transaction failed'}`, 'error', e.signature);
        }
      }
    }

    function showSetStakeAuthorityMessage(message, type, signature) {
      renderTxMessage('setStakeAuthorityMessage', message, type, signature);
    }

    // Wallet Connection State
    let connectedWallet = null;
    let walletPublicKey = null;

    // Check for available wallets
    function getAvailableWallets() {
      const wallets = [];
      
      // X1 Wallet - prioritized first
      if (window.x1?.isX1Wallet) {
        wallets.push({ name: 'X1 Wallet', provider: window.x1, icon: 'x1-logo' });
      }
      if (window.phantom?.solana) {
        wallets.push({ name: 'Phantom', provider: window.phantom.solana, icon: '👻' });
      }
      if (window.solflare) {
        wallets.push({ name: 'Solflare', provider: window.solflare, icon: '🔆' });
      }
      if (window.backpack) {
        wallets.push({ name: 'Backpack', provider: window.backpack, icon: '🎒' });
      }
      if (window.solana && !window.phantom && !window.x1) {
        wallets.push({ name: 'Solana Wallet', provider: window.solana, icon: '💎' });
      }
      
      return wallets;
    }

    // Connect wallet
    async function connectWallet() {
      const wallets = getAvailableWallets();
      
      if (wallets.length === 0) {
        showWalletModal();
        return;
      }
      
      if (wallets.length === 1) {
        await connectToProvider(wallets[0]);
      } else {
        showWalletSelectModal(wallets);
      }
    }

    // Show modal when no wallet is installed
    function showWalletModal() {
      const modal = document.createElement('div');
      modal.className = 'wallet-install-modal';
      modal.id = 'walletInstallModal';
      modal.innerHTML = `
        <div class="wallet-install-content">
          <h3>No Wallet Detected</h3>
          <p>Please install a Solana-compatible wallet to continue:</p>
          <div class="wallet-options">
            <a href="https://chromewebstore.google.com/detail/x1-wallet/kcfmcpdmlchhbikbogddmgopmjbflnae" target="_blank" rel="noopener noreferrer" class="wallet-option">
              <span class="wallet-option-icon x1-wallet-icon"><img src="data:image/webp;base64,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" alt="X1 Wallet"></span>
              <span>X1 Wallet</span>
            </a>
            <a href="https://phantom.app/" target="_blank" rel="noopener noreferrer" class="wallet-option">
              <span class="wallet-option-icon">👻</span>
              <span>Phantom</span>
            </a>
            <a href="https://solflare.com/" target="_blank" rel="noopener noreferrer" class="wallet-option">
              <span class="wallet-option-icon">🔆</span>
              <span>Solflare</span>
            </a>
            <a href="https://backpack.app/" target="_blank" rel="noopener noreferrer" class="wallet-option">
              <span class="wallet-option-icon">🎒</span>
              <span>Backpack</span>
            </a>
          </div>
          <button class="wallet-modal-close" data-action="wallet-install-close">Close</button>
        </div>
      `;
      document.body.appendChild(modal);
      modal.style.display = 'flex';
    }

    function closeWalletInstallModal() {
      const modal = document.getElementById('walletInstallModal');
      if (modal) modal.remove();
    }

    // Show wallet selection modal
    function showWalletSelectModal(wallets) {
      const modal = document.createElement('div');
      modal.className = 'wallet-install-modal';
      modal.id = 'walletSelectModal';
      
      const x1LogoBase64 = 'data:image/webp;base64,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';
      
      const walletButtons = wallets.map(w => {
        const iconHtml = w.icon === 'x1-logo' 
          ? `<span class="wallet-option-icon x1-wallet-icon"><img src="${x1LogoBase64}" alt="X1 Wallet"></span>`
          : `<span class="wallet-option-icon">${w.icon}</span>`;
        return `
          <button class="wallet-option" data-action="wallet-select" data-wallet="${escHtml(w.name)}">
            ${iconHtml}
            <span>${w.name}</span>
          </button>
        `;
      }).join('');
      
      modal.innerHTML = `
        <div class="wallet-install-content">
          <h3>Select Wallet</h3>
          <p>Choose a wallet to connect:</p>
          <div class="wallet-options">
            ${walletButtons}
          </div>
          <button class="wallet-modal-close" data-action="wallet-select-close">Cancel</button>
        </div>
      `;
      document.body.appendChild(modal);
      modal.style.display = 'flex';
    }

    function closeWalletSelectModal() {
      const modal = document.getElementById('walletSelectModal');
      if (modal) modal.remove();
    }

    async function selectWallet(walletName) {
      closeWalletSelectModal();
      const wallets = getAvailableWallets();
      const wallet = wallets.find(w => w.name === walletName);
      if (wallet) {
        await connectToProvider(wallet);
      }
    }

    // Connect to a specific wallet provider
    async function connectToProvider(wallet) {
      try {
        updateWalletStatus('Connecting...', 'connecting');
        
        const response = await wallet.provider.connect();
        
        connectedWallet = wallet;
        walletPublicKey = response.publicKey.toString();
        
        // Update UI
        updateWalletStatus(`${wallet.icon} ${shortenAddress(walletPublicKey)}`, 'connected');
        document.getElementById('connectWalletBtn').style.display = 'none';
        document.getElementById('disconnectWalletBtn').style.display = 'block';
        
        // Update wallet status display in manage modal
        updateManageWalletDisplay();
        
        // If manage modal is open, refresh stake accounts to get fresh authority data
        if (currentManageValidator && currentManageValidator.voteAccount) {
          const currentSelection = selectedAccountType;
          fetchStakeAccounts(currentManageValidator.voteAccount).then((loaded) => {
            if (loaded === false) return;
            if (currentSelection && currentSelection.startsWith('stake-')) {
              setTimeout(() => selectAccount(currentSelection), 100);
            }
          });
        }
        
        // Listen for disconnect
        wallet.provider.on('disconnect', handleDisconnect);
        wallet.provider.on('accountChanged', handleAccountChange);
        
        console.log('Wallet connected:', walletPublicKey);
        
      } catch (error) {
        console.error('Wallet connection error:', error);
        updateWalletStatus('Connection failed', 'error');
        setTimeout(() => {
          updateWalletStatus('No wallet connected', 'disconnected');
        }, 2000);
      }
    }

    function handleDisconnect() {
      connectedWallet = null;
      walletPublicKey = null;
      updateWalletStatus('No wallet connected', 'disconnected');
      document.getElementById('connectWalletBtn').style.display = 'block';
      document.getElementById('disconnectWalletBtn').style.display = 'none';
      
      // Update manage modal if open
      const indicator = document.getElementById('walletStatusIndicator');
      if (indicator) {
        indicator.classList.remove('connected');
        document.getElementById('walletStatusText').classList.remove('connected');
        document.getElementById('selectedWithdrawAuthority').textContent = 'Connect wallet to view';
        
        // Update authority badge (clickable)
        const authorityBadge = document.getElementById('authorityBadge');
        if (authorityBadge) {
          authorityBadge.className = 'authority-badge clickable';
          authorityBadge.innerHTML = '<span class="authority-badge-icon">🔗</span><span class="authority-badge-text">No wallet connected</span>';
        }
        
        // If a stake account is selected, re-select it to update authority badges
        if (selectedAccountType && selectedAccountType.startsWith('stake-')) {
          selectAccount(selectedAccountType);
        }
      }
    }

    function handleAccountChange(newPublicKey) {
      if (newPublicKey) {
        walletPublicKey = newPublicKey.toString();
        updateWalletStatus(shortenAddress(walletPublicKey), 'connected');
        updateManageWalletDisplay();
        
        // If manage modal is open, refresh stake accounts to get fresh authority data
        if (currentManageValidator && currentManageValidator.voteAccount) {
          const currentSelection = selectedAccountType;
          fetchStakeAccounts(currentManageValidator.voteAccount).then((loaded) => {
            if (loaded === false) return;
            // After refresh, re-select the account to update badges
            if (currentSelection && currentSelection.startsWith('stake-')) {
              setTimeout(() => selectAccount(currentSelection), 100);
            }
          });
        }
        
        console.log('Wallet account changed to:', walletPublicKey);
      } else {
        handleDisconnect();
      }
    }

    async function disconnectWallet() {
      if (connectedWallet && connectedWallet.provider) {
        try {
          await connectedWallet.provider.disconnect();
        } catch (e) {
          console.log('Disconnect error:', e);
        }
      }
      handleDisconnect();
    }

    function updateWalletStatus(text, status) {
      const statusEl = document.getElementById('walletStatusText');
      if (statusEl) {
        statusEl.textContent = text;
        if (status === 'connected') {
          statusEl.classList.add('connected');
        } else {
          statusEl.classList.remove('connected');
        }
      }
    }

    function shortenAddress(address) {
      if (!address) return '';
      return address.slice(0, 4) + '...' + address.slice(-4);
    }

    // Check if connected wallet has withdraw authority
    async function checkWithdrawAuthority() {
      if (!walletPublicKey || !currentManageValidator) return;
      
      const authorityBadge = document.getElementById('authorityBadge');
      
      try {
        // Fetch vote account info to get withdraw authority
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [currentManageValidator.voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        
        const data = await response.json();
        
        if (data.result && data.result.value) {
          const parsed = data.result.value.data.parsed;
          if (parsed && parsed.info) {
            const authorizedWithdrawer = parsed.info.authorizedWithdrawer;
            
            document.getElementById('selectedWithdrawAuthority').textContent = shortenAddress(authorizedWithdrawer);
            
            if (authorizedWithdrawer === walletPublicKey) {
              authorityBadge.className = 'authority-badge has-authority';
              authorityBadge.innerHTML = '<span class="authority-badge-icon">✓</span><span class="authority-badge-text">You have authority</span>';
            } else {
              authorityBadge.className = 'authority-badge no-authority';
              authorityBadge.innerHTML = '<span class="authority-badge-icon">✗</span><span class="authority-badge-text">You do not have authority</span>';
            }
          }
        }
      } catch (e) {
        console.error('Error checking withdraw authority:', e);
        authorityBadge.className = 'authority-badge';
        authorityBadge.innerHTML = '<span class="authority-badge-icon">⚠️</span><span class="authority-badge-text">Error checking authority</span>';
      }
    }

    // Withdraw XNT Modal State
    let withdrawVoteBalanceLamports = 0;
    // Rent-exempt minimum this vote account must keep. Read from the RPC for the
    // account's real size when the modal opens (audit 2026-11-17 #5): the old
    // hard-coded 0.02 XNT is below the 0.0270744 XNT a 3,762-byte vote account
    // needs, so every MAX withdraw failed preflight with InsufficientFunds.
    // null = not loaded yet → nothing can be withdrawn.
    let withdrawVoteRentLamports = null;
    const VOTE_ACCOUNT_SPACE_FALLBACK = 3762;   // only if the RPC answer carries no `space`
    function withdrawVoteAvailableLamports() {
      if (withdrawVoteRentLamports == null) return 0;
      return Math.max(0, withdrawVoteBalanceLamports - withdrawVoteRentLamports);
    }
    let voteAccountWithdrawAuthority = null;
    let userHasWithdrawAuthority = false;

    function initiateWithdraw() {
      if (!currentManageValidator) return;
      if (!walletPublicKey) {
        showWalletRequired('withdraw XNT');
        return;
      }
      
      // Populate modal with validator info
      document.getElementById('withdrawSourceName').textContent = currentManageValidator.name;
      document.getElementById('withdrawSourceAddress').textContent = currentManageValidator.voteAccount;
      document.getElementById('withdrawSourceCopyBtn').innerHTML = getCopyButtonHtml(currentManageValidator.voteAccount);
      
      // Reset form
      document.getElementById('withdrawAmountInput').value = '';
      document.getElementById('withdrawDestinationInput').value = '';
      document.getElementById('withdrawSummaryAmount').textContent = '0.0000 XNT';
      document.getElementById('withdrawSummaryTotal').textContent = '0.0000 XNT';
      document.getElementById('withdrawAvailableBalance').textContent = 'Loading...';
      document.getElementById('withdrawMessage').style.display = 'none';
      document.getElementById('withdrawConfirmBtn').disabled = true;
      document.getElementById('withdrawConfirmBtn').textContent = 'Withdraw XNT';
      document.getElementById('withdrawConfirmBtn').onclick = confirmWithdrawXnt;
      document.getElementById('withdrawXntCancelBtn').textContent = 'Cancel';
      document.getElementById('withdrawAuthorityWarning').style.display = 'none';
      document.getElementById('withdrawBalanceNote').textContent = 'The rent-exempt minimum must remain in the vote account';
      withdrawVoteBalanceLamports = 0;
      withdrawVoteRentLamports = null;
      
      // Fetch vote account data and check authority
      fetchWithdrawModalData();
      
      // Show modal
      document.getElementById('withdrawXntModal').style.display = 'flex';
    }

    function closeWithdrawXntModal() {
      document.getElementById('withdrawXntModal').style.display = 'none';
    }

    async function fetchWithdrawModalData() {
      const forVote = currentManageValidator.voteAccount;
      const stillCurrent = () => currentManageValidator && currentManageValidator.voteAccount === forVote;
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [currentManageValidator.voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        
        const data = await response.json();
        if (!stillCurrent()) return;   // the modal was reopened for another validator meanwhile
        
        if (data.result && data.result.value) {
          // Reserve the rent-exempt minimum for this account's size (asked from the RPC)
          const space = Number.isInteger(data.result.value.space) ? data.result.value.space : VOTE_ACCOUNT_SPACE_FALLBACK;
          const rentLamports = await fetchRentExemptLamports(space);
          if (!stillCurrent()) return;
          
          withdrawVoteBalanceLamports = data.result.value.lamports;
          withdrawVoteRentLamports = rentLamports;
          const availableXNT = lamportsToXNT(withdrawVoteAvailableLamports());
          
          document.getElementById('withdrawAvailableBalance').textContent = formatNumber(availableXNT, 4);
          document.getElementById('withdrawBalanceNote').textContent =
            'The rent-exempt minimum (' + lamportsToXNT(rentLamports).toFixed(9).replace(/0+$/, '').replace(/\.$/, '') + ' XNT) must remain in the vote account';
          
          // Get withdraw authority
          const parsed = data.result.value.data.parsed;
          if (parsed && parsed.info) {
            voteAccountWithdrawAuthority = parsed.info.authorizedWithdrawer;
            
            // Auto-fill destination with withdraw authority
            document.getElementById('withdrawDestinationInput').value = voteAccountWithdrawAuthority;
            
            // Check if user has authority
            if (voteAccountWithdrawAuthority === walletPublicKey) {
              userHasWithdrawAuthority = true;
              document.getElementById('withdrawAuthorityWarning').style.display = 'none';
              document.getElementById('withdrawConfirmBtn').disabled = false;
            } else {
              userHasWithdrawAuthority = false;
              document.getElementById('withdrawAuthorityWarning').style.display = 'flex';
              document.getElementById('withdrawConfirmBtn').disabled = true;
            }
          }
        } else {
          document.getElementById('withdrawAvailableBalance').textContent = '0.0000';
          withdrawVoteBalanceLamports = 0;
          withdrawVoteRentLamports = null;
        }
      } catch (e) {
        console.error('Error fetching vote account data:', e);
        if (!stillCurrent()) return;
        document.getElementById('withdrawAvailableBalance').textContent = 'Error';
        withdrawVoteBalanceLamports = 0;
        withdrawVoteRentLamports = null;
      }
    }

    function setWithdrawAmount(percentage) {
      // Everything above the rent-exempt minimum (0 until the modal has loaded it)
      const availableLamports = withdrawVoteAvailableLamports();
      
      if (availableLamports <= 0) return;
      
      const amountLamports = Math.floor(availableLamports * (percentage / 100));
      
      document.getElementById('withdrawAmountInput').value = xntInputFloor4(amountLamports);   // round down, never past the limit
      updateWithdrawSummary();
    }

    function updateWithdrawSummary() {
      const input = document.getElementById('withdrawAmountInput');
      const amount = parseFloat(input.value) || 0;
      const fee = 0.000005; // Estimated network fee
      const received = Math.max(0, amount - fee);
      
      document.getElementById('withdrawSummaryAmount').textContent = formatNumber(amount, 4) + ' XNT';
      document.getElementById('withdrawSummaryTotal').textContent = formatNumber(received, 6) + ' XNT';
    }

    async function confirmWithdrawXnt() {
      if (!userHasWithdrawAuthority) {
        showWithdrawMessage('You do not have withdraw authority for this vote account.', 'error');
        return;
      }
      
      const amountInput = document.getElementById('withdrawAmountInput');
      const amount = parseFloat(amountInput.value);
      
      if (!amount || amount <= 0) {
        showWithdrawMessage('Please enter a valid amount.', 'error');
        return;
      }
      
      if (withdrawVoteRentLamports == null) {
        showWithdrawMessage('The vote account balance has not loaded yet. Close this window and open it again.', 'error');
        return;
      }
      const availableLamports = withdrawVoteBalanceLamports - withdrawVoteRentLamports;
      // A typed amount within 0.0001 XNT above the limit (the rounded figure shown) means "all of it".
      const amountLamports = clampToLimitLamports(Math.floor(amount * 1000000000), availableLamports);
      
      if (amountLamports > availableLamports) {
        showWithdrawMessage('Amount exceeds available balance (after rent reserve).', 'error');
        return;
      }
      
      const destinationAddress = document.getElementById('withdrawDestinationInput').value.trim();
      
      if (!destinationAddress || !isValidPubkey(destinationAddress)) {
        showWithdrawMessage('Please enter a valid destination address.', 'error');
        return;
      }
      
      // Declared outside try so the catch block can verify the tx on a false expiry
      let connection = null;
      let signature = null;

      try {
        const btn = document.getElementById('withdrawConfirmBtn');
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        
        showWithdrawMessage('Preparing withdraw transaction...', 'info');
        
        const { Connection, PublicKey, Transaction, TransactionInstruction } = solanaWeb3;
        
        connection = new Connection(RPC_URL, 'confirmed');
        const voteAccountPubkey = new PublicKey(currentManageValidator.voteAccount);
        const withdrawAuthorityPubkey = new PublicKey(walletPublicKey);
        const destinationPubkey = new PublicKey(destinationAddress);
        
        // Vote Program ID
        const VOTE_PROGRAM_ID = new PublicKey('Vote111111111111111111111111111111111111111');
        
        // Create withdraw instruction data
        // Instruction index 3 = Withdraw, followed by lamports (8 bytes LE)
        const data = new Uint8Array(12);
        const dataView = new DataView(data.buffer);
        dataView.setUint32(0, 3, true); // Withdraw instruction index
        // Write lamports as 64-bit LE with range-safety guard
        writeU64LE(dataView, 4, amountLamports);
        
        // Create the withdraw instruction
        const withdrawInstruction = new TransactionInstruction({
          keys: [
            { pubkey: voteAccountPubkey, isSigner: false, isWritable: true },
            { pubkey: destinationPubkey, isSigner: false, isWritable: true },
            { pubkey: withdrawAuthorityPubkey, isSigner: true, isWritable: false }
          ],
          programId: VOTE_PROGRAM_ID,
          data: data
        });
        
        // Create transaction
        const transaction = new Transaction().add(withdrawInstruction);
        
        // Get recent blockhash (use 'confirmed' for the full ~150-block validity
        // window — 'finalized' is already ~30+ slots old and shrinks the window)
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = withdrawAuthorityPubkey;
        
        btn.textContent = 'Awaiting Wallet Approval...';
        showWithdrawMessage('Please approve the transaction in your wallet...', 'info');
        
        // Sign and send
        if (connectedWallet && connectedWallet.provider) {
          
          // Try signAndSendTransaction first
          signature = await signSendTx(connection, transaction);
          
          btn.textContent = 'Confirming...';
          showWithdrawMessage('Transaction sent! Waiting for confirmation...', 'info');
          
          // Wait for confirmation (robust: re-checks the signature on-chain a
          // few times on a "block height exceeded"/expired timeout before
          // reporting failure — same helper the rest of the app uses).
          await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showWithdrawMessage });
          
          btn.textContent = 'Success!';
          btn.onclick = closeWithdrawXntModal;
          btn.disabled = false;
          document.getElementById('withdrawXntCancelBtn').textContent = 'Close';
          showWithdrawMessage(`Withdrawal confirmed! Signature: ${signature.slice(0, 16)}...`, 'success', signature);
          
          // Refresh balances (but don't auto-close modal)
          setTimeout(() => {
            fetchManageValidatorData(currentManageValidator.voteAccount);
            fetchWithdrawModalData();
          }, 2000);
          
        } else {
          throw new Error('Wallet not connected properly');
        }
        
      } catch (e) {
        console.error('Withdraw transaction error:', e);
        
        const btn = document.getElementById('withdrawConfirmBtn');
        btn.disabled = false;
        btn.textContent = 'Withdraw XNT';
        
        if (e.message && (e.message.includes('User rejected') || e.message.includes('rejected'))) {
          showWithdrawMessage('Transaction cancelled by user.', 'error');
        } else if (e.message && e.message.includes('Plugin Closed')) {
          showWithdrawMessage('Wallet closed unexpectedly. Please try again.', 'error');
        } else {
          showWithdrawMessage(`Transaction failed: ${e.message || 'Unknown error'}`, 'error', e.signature);
        }
      }
    }

    function showWithdrawMessage(message, type, signature) {
      renderTxMessage('withdrawMessage', message, type, signature);
    }

    // Change Commission Modal State
    let currentCommission = 0;
    let userHasCommissionAuthority = false;

    function initiateChangeCommission() {
      if (!currentManageValidator) return;
      if (!walletPublicKey) {
        showWalletRequired('change commission');
        return;
      }
      
      // Populate modal
      document.getElementById('commissionValidatorName').textContent = currentManageValidator.name;
      document.getElementById('commissionVoteAddress').textContent = currentManageValidator.voteAccount;
      document.getElementById('commissionVoteCopyBtn').innerHTML = getCopyButtonHtml(currentManageValidator.voteAccount);
      document.getElementById('commissionCurrentValue').textContent = currentManageValidator.commission;
      currentCommission = currentManageValidator.commission;
      
      // Reset form
      document.getElementById('commissionNewInput').value = '';
      document.getElementById('commissionMessage').style.display = 'none';
      document.getElementById('commissionConfirmBtn').disabled = true;
      document.getElementById('commissionConfirmBtn').textContent = 'Update Commission';
      document.getElementById('commissionConfirmBtn').onclick = confirmChangeCommission;
      document.getElementById('commissionCancelBtn').textContent = 'Cancel';
      document.getElementById('commissionAuthorityWarning').style.display = 'none';
      
      // Check authority
      checkCommissionAuthority();
      
      // Show modal
      document.getElementById('commissionModal').style.display = 'flex';
    }

    function closeCommissionModal() {
      document.getElementById('commissionModal').style.display = 'none';
    }

    async function checkCommissionAuthority() {
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [currentManageValidator.voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        
        const data = await response.json();
        
        if (data.result && data.result.value) {
          const parsed = data.result.value.data.parsed;
          if (parsed && parsed.info) {
            // The authorized withdrawer can also change commission
            const authorizedWithdrawer = parsed.info.authorizedWithdrawer;
            
            if (authorizedWithdrawer === walletPublicKey) {
              userHasCommissionAuthority = true;
              document.getElementById('commissionAuthorityWarning').style.display = 'none';
              document.getElementById('commissionConfirmBtn').disabled = false;
            } else {
              userHasCommissionAuthority = false;
              document.getElementById('commissionAuthorityWarning').style.display = 'flex';
              document.getElementById('commissionConfirmBtn').disabled = true;
            }
          }
        }
      } catch (e) {
        console.error('Error checking commission authority:', e);
        userHasCommissionAuthority = false;
        document.getElementById('commissionConfirmBtn').disabled = true;
      }
    }

    async function confirmChangeCommission() {
      if (!userHasCommissionAuthority) {
        showCommissionMessage('You do not have authority to change commission.', 'error');
        return;
      }
      
      // Whole percent only: the instruction below carries one byte. parseInt() turned 7.5 into 7.
      const entered = document.getElementById('commissionNewInput').value.trim();
      const newCommission = /^\d+$/.test(entered) ? Number(entered) : NaN;
      
      if (!(newCommission >= 0 && newCommission <= 100)) {
        showCommissionMessage(/^\d*\.\d+$/.test(entered)
          ? `${entered}% is not possible here: please enter a whole number from 0 to 100, without decimals.`
          : 'Please enter a whole number from 0 to 100.', 'error');
        return;
      }
      
      if (newCommission === currentCommission) {
        showCommissionMessage('New commission is the same as current commission.', 'error');
        return;
      }
      
      try {
        const btn = document.getElementById('commissionConfirmBtn');
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        
        showCommissionMessage('Preparing commission update transaction...', 'info');
        
        const { Connection, PublicKey, Transaction, TransactionInstruction } = solanaWeb3;
        
        const connection = new Connection(RPC_URL, 'confirmed');
        const voteAccountPubkey = new PublicKey(currentManageValidator.voteAccount);
        const authorityPubkey = new PublicKey(walletPublicKey);
        
        // Vote Program ID
        const VOTE_PROGRAM_ID = new PublicKey('Vote111111111111111111111111111111111111111');
        
        // Create update commission instruction data
        // Instruction index 5 = UpdateCommission, followed by new commission (1 byte)
        const data = new Uint8Array(5);
        const dataView = new DataView(data.buffer);
        dataView.setUint32(0, 5, true); // UpdateCommission instruction index
        data[4] = newCommission; // New commission percentage (1 byte)
        
        // Create the update commission instruction
        const updateCommissionInstruction = new TransactionInstruction({
          keys: [
            { pubkey: voteAccountPubkey, isSigner: false, isWritable: true },
            { pubkey: authorityPubkey, isSigner: true, isWritable: false }
          ],
          programId: VOTE_PROGRAM_ID,
          data: data
        });
        
        // Create transaction
        const transaction = new Transaction().add(updateCommissionInstruction);
        
        // Get recent blockhash
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('finalized');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = authorityPubkey;
        
        btn.textContent = 'Awaiting Wallet Approval...';
        showCommissionMessage('Please approve the transaction in your wallet...', 'info');
        
        // Sign and send using wallet
        if (connectedWallet && connectedWallet.provider) {
          let signature;
          
          // Try signAndSendTransaction first
          signature = await signSendTx(connection, transaction);
          
          btn.textContent = 'Confirming...';
          showCommissionMessage('Transaction sent! Waiting for confirmation...', 'info');
          
          // Wait for confirmation
          await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showCommissionMessage });
          
          btn.textContent = 'Success!';
          btn.onclick = closeCommissionModal;
          btn.disabled = false;
          document.getElementById('commissionCancelBtn').textContent = 'Close';
          // Delayed commission updates (SIMD-0249, active on X1 since epoch 404): rewards of epoch
          // E use the rate that was set at the start of epoch E-1, so a change made now counts from
          // the epoch after next.
          const setIn = networkEpochNow();
          showCommissionMessage(`Commission set to ${newCommission}%! It applies to rewards earned from ${setIn === null ? 'the epoch after next' : 'epoch ' + (setIn + 2)} on; until then the old rate is paid. Signature: ${signature.slice(0, 16)}...`, 'success', signature);
          
          // Update the local state
          currentManageValidator.commission = newCommission;
          document.getElementById('selectedCommission').textContent = newCommission + '%';
          document.getElementById('commissionCurrentValue').textContent = newCommission;
          currentCommission = newCommission;
          
        } else {
          throw new Error('Wallet not connected properly');
        }
        
      } catch (e) {
        console.error('Commission update error:', e);
        
        const btn = document.getElementById('commissionConfirmBtn');
        btn.disabled = false;
        btn.textContent = 'Update Commission';
        
        if (e.message && (e.message.includes('User rejected') || e.message.includes('rejected'))) {
          showCommissionMessage('Transaction cancelled by user.', 'error');
        } else if (e.message && (e.message.includes('Plugin Closed') || e.message.includes('simulation') || e.message.includes('0x0'))) {
          showCommissionMessage('The transaction did not go through. Check that the connected wallet is the withdraw authority and holds a little XNT for the fee, then try again.', 'error', e.signature);
        } else {
          showCommissionMessage(`Transaction failed: ${e.message || 'Unknown error'}`, 'error', e.signature);
        }
      }
    }

    function showCommissionMessage(message, type, signature) {
      renderTxMessage('commissionMessage', message, type, signature);
    }

    // Update Identity Modal State
    let userHasIdentityAuthority = false;

    function initiateUpdateIdentity() {
      if (!currentManageValidator) return;
      if (!walletPublicKey) {
        showWalletRequired('update identity');
        return;
      }
      
      // Populate modal
      document.getElementById('identityCurrentName').textContent = currentManageValidator.name;
      document.getElementById('identityAccountAddress').textContent = currentManageValidator.identityPubkey || 'Unknown';
      if (currentManageValidator.identityPubkey) {
        document.getElementById('identityAccountCopyBtn').innerHTML = getCopyButtonHtml(currentManageValidator.identityPubkey);
      }
      
      // Pre-fill with current values if available
      document.getElementById('identityNameInput').value = currentManageValidator.name || '';
      document.getElementById('identityWebsiteInput').value = '';
      document.getElementById('identityIconInput').value = currentManageValidator.iconUrl || '';
      
      // Reset state
      document.getElementById('identityMessage').style.display = 'none';
      document.getElementById('identityConfirmBtn').disabled = true;
      document.getElementById('identityConfirmBtn').textContent = 'Update Identity';
      document.getElementById('identityConfirmBtn').onclick = confirmUpdateIdentity;
      document.getElementById('identityCancelBtn').textContent = 'Cancel';
      document.getElementById('identityAuthorityWarning').style.display = 'none';
      document.getElementById('iconPreviewSection').style.display = 'none';
      lastPreviewedIconUrl = null;
      
      // Check if connected wallet is the identity
      checkIdentityAuthority();
      
      // Show modal
      document.getElementById('identityModal').style.display = 'flex';
      
      // Try to load current identity info
      loadCurrentIdentityInfo();
    }

    function closeIdentityModal() {
      document.getElementById('identityModal').style.display = 'none';
    }

    function checkIdentityAuthority() {
      const identityPubkey = currentManageValidator.identityPubkey;
      
      if (identityPubkey && identityPubkey === walletPublicKey) {
        userHasIdentityAuthority = true;
        document.getElementById('identityAuthorityWarning').style.display = 'none';
        document.getElementById('identityConfirmBtn').disabled = !identityInfoLoaded;
      } else {
        userHasIdentityAuthority = false;
        document.getElementById('identityAuthorityWarning').style.display = 'flex';
        document.getElementById('identityConfirmBtn').disabled = true;
      }
    }

    // ─── On-chain validator info (what `solana validator-info publish` writes) ───
    // A Config-program account, 643 bytes, created at a RANDOM address on the first
    // publish (not a PDA — checked 2026-10-16: 0 of 50 accounts match a PDA). Layout:
    //   ConfigKeys  = short_vec len (1 byte: 2) + [Va1idator1nfo…, false] + [identity, true]   (67 bytes)
    //   ValidatorInfo { info: String } = u64 LE length + JSON utf-8                             (≤ 576 bytes)
    // The Config Store instruction data is exactly those bytes; its accounts are the info
    // account (writable; signer only when it is being created) + the identity (signer).
    const VALIDATOR_INFO_KEY = 'Va1idator1nfo111111111111111111111111111111';
    const CONFIG_PROGRAM_KEY = 'Config1111111111111111111111111111111111111';
    const VALIDATOR_INFO_SPACE = 643;
    const VALIDATOR_INFO_MAX_JSON = VALIDATOR_INFO_SPACE - 67 - 8;   // 568 bytes
    const VALIDATOR_INFO_MAX_SHORT = 80;                             // name / website / iconUrl (CLI limit)
    let identityInfoAccount = null;   // { pubkey, info } for the existing account, or null
    let identityInfoLoaded = false;

    // Find this identity's validator-info account and parse its JSON.
    async function fetchIdentityInfoAccount(identity) {
      const res = await fetch(RPC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0', id: 1, method: 'getProgramAccounts',
          params: [CONFIG_PROGRAM_KEY, {
            encoding: 'base64',
            filters: [
              { dataSize: VALIDATOR_INFO_SPACE },
              { memcmp: { offset: 1, bytes: VALIDATOR_INFO_KEY } },
              { memcmp: { offset: 34, bytes: identity } }
            ]
          }]
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || 'RPC error');
      const found = [];
      for (const a of (data.result || [])) {
        try {
          const bytes = Uint8Array.from(atob(a.account.data[0]), c => c.charCodeAt(0));
          if (bytes[0] !== 2 || bytes[66] !== 1) continue;            // identity must be the signer key
          const len = Number(new DataView(bytes.buffer).getBigUint64(67, true));
          const info = JSON.parse(new TextDecoder().decode(bytes.slice(75, 75 + len)));
          found.push({ pubkey: a.pubkey, info: (info && typeof info === 'object') ? info : {} });
        } catch (e) { /* unparsable account — skip */ }
      }
      if (found.length > 1) console.warn('[identity] ' + found.length + ' validator-info accounts for this identity; updating', found[0].pubkey);
      return found[0] || null;
    }

    // Config Store instruction data for a validator-info update.
    function encodeValidatorInfo(identityPubkey, json) {
      const { PublicKey } = solanaWeb3;
      const str = new TextEncoder().encode(json);
      const out = new Uint8Array(75 + str.length);
      out[0] = 2;
      out.set(new PublicKey(VALIDATOR_INFO_KEY).toBytes(), 1); out[33] = 0;
      out.set(identityPubkey.toBytes(), 34);                   out[66] = 1;
      new DataView(out.buffer).setBigUint64(67, BigInt(str.length), true);
      out.set(str, 75);
      return out;
    }

    // Pre-fill the form from the account on chain and remember it for the update.
    async function loadCurrentIdentityInfo() {
      const identity = currentManageValidator && currentManageValidator.identityPubkey;
      identityInfoAccount = null;
      identityInfoLoaded = false;
      if (!identity) return;
      const btn = document.getElementById('identityConfirmBtn');
      btn.disabled = true;
      btn.textContent = 'Loading current info…';
      try {
        const acct = await fetchIdentityInfoAccount(identity);
        if (!currentManageValidator || currentManageValidator.identityPubkey !== identity) return;
        identityInfoAccount = acct;
        if (acct) {
          const i = acct.info;
          if (typeof i.name === 'string') document.getElementById('identityNameInput').value = i.name;
          document.getElementById('identityWebsiteInput').value = typeof i.website === 'string' ? i.website : '';
          document.getElementById('identityIconInput').value = typeof i.iconUrl === 'string' ? i.iconUrl : '';
          if (typeof previewIcon === 'function') previewIcon();
        } else {
          showIdentityMessage('No validator info published for this identity yet — saving will create it (about 0.0054 XNT of rent, paid by the identity).', 'info');
        }
        identityInfoLoaded = true;
      } catch (e) {
        console.error('Could not load current identity info:', e);
        showIdentityMessage('Could not load the current validator info (' + (e.message || 'network error') + '). Close and reopen to retry.', 'error');
      } finally {
        btn.textContent = 'Update Identity';
        btn.disabled = !(userHasIdentityAuthority && identityInfoLoaded);
      }
    }

    // Last URL previewed, so a blur with an unchanged URL does not re-show a preview whose
    // image failed (that re-show moved the Update button mid-click). Reset when the modal opens.
    let lastPreviewedIconUrl = null;
    function previewIcon() {
      const iconUrl = document.getElementById('identityIconInput').value.trim();
      const previewSection = document.getElementById('iconPreviewSection');
      const previewImg = document.getElementById('iconPreviewImg');
      if (iconUrl === lastPreviewedIconUrl) return;
      lastPreviewedIconUrl = iconUrl;
      
      if (iconUrl && iconUrl.startsWith('http')) {
        previewImg.src = iconUrl;
        previewSection.style.display = 'block';
      } else {
        previewSection.style.display = 'none';
      }
    }

    function hideIconPreview() {
      document.getElementById('iconPreviewSection').style.display = 'none';
    }

    async function confirmUpdateIdentity() {
      if (!userHasIdentityAuthority) {
        showIdentityMessage('You do not have authority to update this validator\'s identity.', 'error');
        return;
      }
      if (!identityInfoLoaded) {
        showIdentityMessage('Current validator info has not loaded yet.', 'error');
        return;
      }

      const validatorName = document.getElementById('identityNameInput').value.trim();
      const website = document.getElementById('identityWebsiteInput').value.trim();
      const iconUrl = document.getElementById('identityIconInput').value.trim();

      if (!validatorName) { showIdentityMessage('Please enter a validator name.', 'error'); return; }
      for (const [label, val] of [['Name', validatorName], ['Website', website], ['Icon URL', iconUrl]]) {
        if (val.length > VALIDATOR_INFO_MAX_SHORT) { showIdentityMessage(label + ' is too long (max ' + VALIDATOR_INFO_MAX_SHORT + ' characters).', 'error'); return; }
      }
      if (website && !/^https?:\/\/\S+$/i.test(website)) { showIdentityMessage('Website must start with http:// or https://', 'error'); return; }
      if (iconUrl && !/^https?:\/\/\S+$/i.test(iconUrl)) { showIdentityMessage('Icon URL must start with http:// or https://', 'error'); return; }

      // Keep every field already on chain (details, keybaseUsername, …); only these three change.
      const merged = Object.assign({}, identityInfoAccount ? identityInfoAccount.info : {});
      merged.name = validatorName;
      if (website) merged.website = website; else delete merged.website;
      if (iconUrl) merged.iconUrl = iconUrl; else delete merged.iconUrl;
      const sorted = {};
      Object.keys(merged).sort().forEach(k => { sorted[k] = merged[k]; });   // same key order as the CLI
      const infoJson = JSON.stringify(sorted);
      if (new TextEncoder().encode(infoJson).length > VALIDATOR_INFO_MAX_JSON) {
        showIdentityMessage('Validator info is too long to fit on chain (max ' + VALIDATOR_INFO_MAX_JSON + ' bytes). Shorten a field.', 'error');
        return;
      }

      const btn = document.getElementById('identityConfirmBtn');
      try {
        btn.disabled = true;
        btn.textContent = 'Preparing Transaction...';
        showIdentityMessage('Preparing validator info update...', 'info');

        const { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, Keypair } = solanaWeb3;
        const connection = new Connection(RPC_URL, 'confirmed');
        const identityPubkey = new PublicKey(walletPublicKey);
        const configProgram = new PublicKey(CONFIG_PROGRAM_KEY);
        const transaction = new Transaction();
        let newInfoKeypair = null;
        let infoPubkey;

        if (identityInfoAccount) {
          infoPubkey = new PublicKey(identityInfoAccount.pubkey);
        } else {
          // First publish: create the 643-byte account at a fresh address, like the CLI.
          newInfoKeypair = Keypair.generate();
          infoPubkey = newInfoKeypair.publicKey;
          const rent = await fetchRentExemptLamports(VALIDATOR_INFO_SPACE);   // core.js helper (audit #18)
          const bal = await connection.getBalance(identityPubkey);
          if (bal < rent + 1000000) {
            throw new Error('The identity wallet needs about ' + ((rent + 1000000) / 1e9).toFixed(4) + ' XNT to create the info account (has ' + (bal / 1e9).toFixed(4) + ').');
          }
          transaction.add(SystemProgram.createAccount({
            fromPubkey: identityPubkey,
            newAccountPubkey: infoPubkey,
            lamports: rent,
            space: VALIDATOR_INFO_SPACE,
            programId: configProgram
          }));
        }

        transaction.add(new TransactionInstruction({
          programId: configProgram,
          keys: [
            { pubkey: infoPubkey, isSigner: !!newInfoKeypair, isWritable: true },
            { pubkey: identityPubkey, isSigner: true, isWritable: false }
          ],
          data: encodeValidatorInfo(identityPubkey, infoJson)
        }));

        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('finalized');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = identityPubkey;

        if (newInfoKeypair) {
          // Priority fee BEFORE partialSign, or the new account's signature is invalidated.
          await refreshPriorityFee(connection);
          addPriorityFee(transaction);
          transaction.partialSign(newInfoKeypair);
        }

        btn.textContent = 'Awaiting Wallet Approval...';
        showIdentityMessage('Please approve the transaction in your wallet...', 'info');
        if (!connectedWallet || !connectedWallet.provider) throw new Error('Wallet not connected properly');

        const signature = await signSendTx(connection, transaction);
        btn.textContent = 'Confirming...';
        showIdentityMessage('Transaction sent! Waiting for confirmation...', 'info');
        await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showIdentityMessage });

        btn.textContent = 'Success!';
        btn.onclick = closeIdentityModal;
        btn.disabled = false;
        document.getElementById('identityCancelBtn').textContent = 'Close';
        showIdentityMessage((newInfoKeypair ? 'Validator info published' : 'Validator info updated') + '! Other sites pick it up as they refresh.', 'success', signature);

        // Local state + this tab's identity cache, so the new name shows after a reload.
        identityInfoAccount = { pubkey: infoPubkey.toBase58(), info: sorted };
        currentManageValidator.name = validatorName;
        currentManageValidator.iconUrl = iconUrl || '';
        document.getElementById('manageValidatorName').textContent = validatorName;
        try { sessionStorage.removeItem(IDENTITIES_CACHE_KEY); } catch (e) { /* storage blocked */ }
      } catch (e) {
        console.error('Identity update error:', e);
        btn.disabled = false;
        btn.textContent = 'Update Identity';
        const m = (e && e.message) || 'Unknown error';
        if (/reject/i.test(m)) showIdentityMessage('Transaction cancelled by user.', 'error');
        else showIdentityMessage('Transaction failed: ' + m, 'error', e && e.signature);
      }
    }

    function showIdentityMessage(message, type, signature) {
      renderTxMessage('identityMessage', message, type, signature);
    }

    // Change Vote Account Authority state
    let voteAuthorityType = 'vote'; // 'vote' or 'withdraw'
    let voteAccountAuthorities = { vote: null, withdraw: null };

    function initiateChangeAuthority() {
      if (!currentManageValidator) return;
      if (!walletPublicKey) {
        showWalletRequired('change authority');
        return;
      }
      
      // Reset state
      voteAuthorityType = 'vote';
      voteAccountAuthorities = { vote: null, withdraw: null };
      
      // Populate modal
      document.getElementById('changeVoteValidatorName').textContent = currentManageValidator.name;
      document.getElementById('changeVoteAccountAddress').textContent = shortenAddress(currentManageValidator.voteAccount);
      document.getElementById('changeVoteAccountCopyBtn').innerHTML = getCopyButtonHtml(currentManageValidator.voteAccount);
      
      // Reset form
      document.getElementById('newVoteAuthorityInput').value = '';
      document.getElementById('changeVoteAuthorityMessage').style.display = 'none';
      document.getElementById('changeVoteAuthorityBtn').disabled = true;
      document.getElementById('changeVoteAuthorityBtn').textContent = 'Change Authority';
      document.getElementById('changeVoteAuthorityBtn').onclick = confirmChangeVoteAuthority;
      document.getElementById('changeVoteAuthorityCancelBtn').textContent = 'Cancel';
      
      // Reset authority type buttons
      document.getElementById('voteAuthorityTypeBtn').classList.add('active');
      document.getElementById('withdrawAuthorityTypeBtn').classList.remove('active');
      
      // Fetch vote account authorities
      fetchVoteAccountAuthorities();
      
      // Show modal
      document.getElementById('changeVoteAuthorityModal').style.display = 'flex';
    }

    function closeChangeVoteAuthorityModal() {
      document.getElementById('changeVoteAuthorityModal').style.display = 'none';
    }

    async function fetchVoteAccountAuthorities() {
      try {
        document.getElementById('currentVoteAuthority').textContent = 'Loading...';
        
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [currentManageValidator.voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        
        const data = await response.json();
        
        if (data.result && data.result.value) {
          const voteData = data.result.value.data.parsed.info;
          voteAccountAuthorities.vote = voteData.authorizedVoters?.[0]?.authorizedVoter || voteData.authorizedVoter;
          voteAccountAuthorities.withdraw = voteData.authorizedWithdrawer;
          
          // Update display based on selected type
          updateVoteAuthorityDisplay();
        } else {
          document.getElementById('currentVoteAuthority').textContent = 'Unable to fetch';
        }
      } catch (e) {
        console.error('Error fetching vote account authorities:', e);
        document.getElementById('currentVoteAuthority').textContent = 'Error loading';
      }
    }

    function selectVoteAuthorityType(type) {
      voteAuthorityType = type;
      
      // Update button states
      document.getElementById('voteAuthorityTypeBtn').classList.toggle('active', type === 'vote');
      document.getElementById('withdrawAuthorityTypeBtn').classList.toggle('active', type === 'withdraw');
      
      // Update labels
      updateVoteAuthorityDisplay();
      
      // Re-validate input
      validateVoteAuthorityInput();
    }

    function updateVoteAuthorityDisplay() {
      const currentAuthority = voteAuthorityType === 'vote' ? voteAccountAuthorities.vote : voteAccountAuthorities.withdraw;
      const typeLabel = voteAuthorityType === 'vote' ? 'Vote' : 'Withdraw';
      
      document.getElementById('currentVoteAuthorityLabel').textContent = `Current ${typeLabel} Authority:`;
      document.getElementById('newVoteAuthorityLabel').textContent = `New ${typeLabel} Authority:`;
      
      if (currentAuthority) {
        document.getElementById('currentVoteAuthority').textContent = shortenAddress(currentAuthority);
        document.getElementById('currentVoteAuthorityCopyBtn').innerHTML = getCopyButtonHtml(currentAuthority);
        
        // Check if wallet has authority
        const hasAuthority = currentAuthority === walletPublicKey;
        const warning = document.getElementById('voteAuthorityWarning');
        
        if (!hasAuthority) {
          warning.style.display = 'flex';
          document.getElementById('voteAuthorityWarningText').textContent = 
            `Your connected wallet is not the current ${typeLabel.toLowerCase()} authority for this vote account.`;
        } else {
          warning.style.display = 'none';
        }
      } else {
        document.getElementById('currentVoteAuthority').textContent = 'Loading...';
        document.getElementById('currentVoteAuthorityCopyBtn').innerHTML = '';
      }
    }

    function useWalletForVoteAuthority() {
      if (walletPublicKey) {
        document.getElementById('newVoteAuthorityInput').value = walletPublicKey;
        validateVoteAuthorityInput();
      }
    }

    function validateVoteAuthorityInput() {
      const input = document.getElementById('newVoteAuthorityInput').value.trim();
      const btn = document.getElementById('changeVoteAuthorityBtn');
      const currentAuthority = voteAuthorityType === 'vote' ? voteAccountAuthorities.vote : voteAccountAuthorities.withdraw;
      const hasAuthority = currentAuthority === walletPublicKey;
      
      // Validate: must have authority, and the input must be an address that can be a wallet
      // and differs from the current one (see authorityAddressProblem)
      const problem = voteAuthorityProblem(input);
      btn.disabled = !(hasAuthority && !problem);
      // Say why a complete address is refused; stay quiet while it is still being typed
      if (problem && isValidPubkey(input)) showChangeVoteAuthorityMessage(problem, 'error');
      else document.getElementById('changeVoteAuthorityMessage').style.display = 'none';
    }

    // Why this address cannot become the vote account's vote / withdraw authority (null = acceptable).
    function voteAuthorityProblem(newAuthority) {
      return authorityAddressProblem(newAuthority, {
        current: voteAuthorityType === 'vote' ? voteAccountAuthorities.vote : voteAccountAuthorities.withdraw,
        forbidden: [{ address: currentManageValidator?.voteAccount, label: 'the vote account itself' }],
      });
    }

    function showChangeVoteAuthorityMessage(message, type, signature) {
      renderTxMessage('changeVoteAuthorityMessage', message, type, signature);
    }

    async function confirmChangeVoteAuthority() {
      const newAuthority = document.getElementById('newVoteAuthorityInput').value.trim();
      
      if (!newAuthority || !walletPublicKey || !currentManageValidator) return;

      const problem = voteAuthorityProblem(newAuthority);
      if (problem) {
        showChangeVoteAuthorityMessage(problem + ' Double-check the public key — this action is irreversible.', 'error');
        return;
      }
      
      // If changing vote authority, show scary confirmation first
      if (voteAuthorityType === 'vote') {
        showVoteAuthorityDangerModal();
        return;
      }
      
      // Withdraw authority: irreversible too (audit #4) — full address + typed confirmation first
      const voteAtConfirm = currentManageValidator.voteAccount;
      openAuthorityDangerModal({
        title: 'Confirm the new withdraw authority',
        lead: 'You are about to hand the <strong>withdraw authority</strong> of this vote account to another address. It controls the validator\'s rewards, its commission and every other authority.',
        accountLabel: 'Vote account',
        account: voteAtConfirm,
        amountNote: currentManageValidator.name ? 'Validator: ' + currentManageValidator.name : '',
        next: newAuthority,
        onProceed: async (next) => {
          if (!currentManageValidator || currentManageValidator.voteAccount !== voteAtConfirm || voteAuthorityType !== 'withdraw') return;
          if (voteAuthorityProblem(next)) return;
          await executeVoteAuthorityChange(next);
        },
      });
    }

    function showVoteAuthorityDangerModal() {
      document.getElementById('voteAuthorityConfirmInput').value = '';
      document.getElementById('voteAuthorityDangerBtn').disabled = true;
      document.getElementById('voteAuthorityDangerModal').style.display = 'flex';
    }

    function closeVoteAuthorityDangerModal() {
      document.getElementById('voteAuthorityDangerModal').style.display = 'none';
    }

    function validateVoteAuthorityConfirm() {
      const input = document.getElementById('voteAuthorityConfirmInput').value.trim();
      const btn = document.getElementById('voteAuthorityDangerBtn');
      btn.disabled = input !== 'CHANGE VOTE AUTHORITY';
    }

    async function proceedWithVoteAuthorityChange() {
      closeVoteAuthorityDangerModal();
      const newAuthority = document.getElementById('newVoteAuthorityInput').value.trim();
      await executeVoteAuthorityChange(newAuthority);
    }

    async function executeVoteAuthorityChange(newAuthority) {
      const btn = document.getElementById('changeVoteAuthorityBtn');
      btn.disabled = true;
      btn.textContent = 'Processing...';
      
      try {
        const { PublicKey, VoteProgram, Transaction, Connection } = solanaWeb3;
        const connection = new Connection(RPC_URL, 'confirmed');
        
        const votePubkey = new PublicKey(currentManageValidator.voteAccount);
        const authorizedPubkey = new PublicKey(walletPublicKey);
        const newAuthorizedPubkey = new PublicKey(newAuthority);
        
        let instruction;
        
        if (voteAuthorityType === 'vote') {
          // Change vote authority
          instruction = VoteProgram.authorize({
            votePubkey: votePubkey,
            authorizedPubkey: authorizedPubkey,
            newAuthorizedPubkey: newAuthorizedPubkey,
            voteAuthorizationType: { index: 0 } // 0 = Voter
          });
        } else {
          // Change withdraw authority
          instruction = VoteProgram.authorize({
            votePubkey: votePubkey,
            authorizedPubkey: authorizedPubkey,
            newAuthorizedPubkey: newAuthorizedPubkey,
            voteAuthorizationType: { index: 1 } // 1 = Withdrawer
          });
        }
        
        const transaction = new Transaction().add(instruction);
        
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = authorizedPubkey;
        
        btn.textContent = 'Sign Transaction...';
        showChangeVoteAuthorityMessage('Please approve the transaction in your wallet...', 'info');
        
        let signature;
        signature = await signSendTx(connection, transaction);
        
        btn.textContent = 'Confirming...';
        showChangeVoteAuthorityMessage('Transaction sent! Waiting for confirmation...', 'info');
        
        await confirmWithFallback(connection, signature, blockhash, lastValidBlockHeight, { btn, show: showChangeVoteAuthorityMessage });
        
        const typeLabel = voteAuthorityType === 'vote' ? 'Vote' : 'Withdraw';
        btn.textContent = 'Success!';
        btn.onclick = closeChangeVoteAuthorityModal;
        btn.disabled = false;
        document.getElementById('changeVoteAuthorityCancelBtn').textContent = 'Close';
        showChangeVoteAuthorityMessage(`${typeLabel} authority changed successfully! Signature: ${signature.slice(0, 20)}...`, 'success', signature);
        
        // Refresh authorities display after a delay
        setTimeout(() => {
          fetchVoteAccountAuthorities();
        }, 2000);
        
      } catch (e) {
        console.error('Change vote authority error:', e);
        
        if (e.message?.includes('User rejected') || e.message?.includes('cancelled')) {
          showChangeVoteAuthorityMessage('Transaction cancelled by user.', 'error');
        } else {
          showChangeVoteAuthorityMessage(`Error: ${e.message || 'Transaction failed'}`, 'error', e.signature);
        }
        
        btn.disabled = false;
        btn.textContent = 'Change Authority';
      }
    }

    // Event listeners
    document.getElementById('validatorModal').addEventListener('click', function(e) {
      if (e.target === this) closeValidatorList();
    });

    document.getElementById('manageValidatorModal').addEventListener('click', function(e) {
      if (e.target === this) closeManageValidator();
    });

    document.getElementById('searchInput').addEventListener('keypress', function(e) {
      if (e.key === 'Enter') performSearch();
    });

    Actions.register({
      'wallet-install-close': () => closeWalletInstallModal(),
      'wallet-select':        (el, e, d) => selectWallet(d.wallet),
      'wallet-select-close':  () => closeWalletSelectModal(),
    });
