# ADR 26 | Exchange one local trace with Helix

Proposed on 1 January 2027.

## Decision

Use a local file with the same [validator](../../dist/lab/exchange.js) in both repositories. SOMA Signals exports the stopped recording. Helix can read it, plot it and return its values. Helix can also create a recording from Apple Health XML or final, amended or corrected FHIR heart rate observations using its Rust WASM importer.

The format is `soma.helix/1`. Only six keys are accepted. They are format, origin, kind, unit, t and values. Origin identifies the last writer and supplies no proof of identity. Samples use strictly increasing elapsed seconds starting at zero. The limits are 1 MB, 12,000 samples and 366 days. Units are tied to each channel. No scan, image, subject, filename, absolute timestamp, raw CSI frame or sensor permission travels with the file.

The viewer keeps imported data marked unverified during pause and scrubbing. It preserves sample order. Traces longer than one minute use compressed playback at the displayed rate. The original elapsed values survive export. A new input or a clear action invalidates pending file reads. Signal exchange is independent of study analysis and anatomical registration.

## Tradeoffs

A manual handoff avoids identity linking and background upload. It creates an unencrypted download. Keep it private and delete copies separately. Anyone can write a valid packet. Never treat a file as authenticated sensor evidence.

## Verification and rollback

Run `sh scripts/test.sh` and the companion Helix check `node validation/soma-exchange.mjs ../sona` from the Helix checkout. Confirm that a SOMA recording returns with matching elapsed times and values. An extra field, invalid unit or duplicate timestamp must fail. The integration has no persistent state and can be reverted without a migration.
