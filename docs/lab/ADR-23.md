# ADR 23 | Signals require an input

## Decision

Open Field disconnected. Remove the demonstration generator and download. Never generate a replacement reading during startup, loss of contact or an interruption. Do not connect educational anatomy animations to these measurements.

Display acceleration magnitude from trusted device events, mean green intensity from the center of actual camera frames, or BPM reported by a Bluetooth Heart Rate Service monitor. Reject malformed heart rate packets, missing readings and explicit loss of contact. If contact is unsupported, disclose that fact. Camera brightness is neither a pulse nor an oxygen reading. No frame export or microphone access.

USB serial accepts RuField JSONL with increasing timestamps in seconds and equal length nonnegative subcarrier amplitude arrays. Run the WASM kernel on baseline and new samples only. The CSI graph shows relative radio change, not anatomy or measured physiology. USB senders and files can contain arbitrary data. Imported recordings always carry an unverified label. Do not infer authenticity from transport.

Plot samples in arrival order, with the selected time and value beneath the trace. Stop on leaving Field, backgrounding, cancellation, device loss, five seconds of silence after first input, or sixty seconds of capture. Allow up to thirty seconds for initial approval. Stopped samples become recordings held in memory. Clear signal removes the trace. Devices, OS permissions and browser support vary.

## Verification

226 tests passed. Incremental and batch RuField outputs matched across 687 fixture frames. Heart packet, camera channel, motion trust, serial framing and delayed permission tests use controlled inputs. Chromium at 320 × 568 and 390 × 844 showed a disconnected start. Motion without data timed out without drawing a waveform.

Physical capture still needs verification on each target. Compare monitor readings against the device display, interrupt contact, then disconnect. Confirm no new samples and no live badge. Check camera changes with a light card and motion changes with phone movement. Compare a receiver capture with replay of the same bytes. No clinical validation.

## Rollback

SOMA 12 source 249cb89b2c3e9028ad4b585e6c5a1d38edd84b29 restores the previous viewer including the generated demo. Disable Field if rolling back.

## References

[Heart Rate Service](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/HRS_v1.0/out/en/index-en.html) · [Browser device selection](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice)
