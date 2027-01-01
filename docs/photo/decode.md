# Local photo import

The decoder accepts a selected JPEG, PNG, still WebP or compatible HEIC and HEIF image. The browser must support the codec. If a HEIC cannot be opened, export a JPEG or PNG copy on the device. A camera image is a visual reference for alignment only.

The byte limit is 25 MiB. A bounded read of the first 1 MiB checks the container and declared dimensions. The decoder caps each side at 12,000 pixels and the source at 50 million pixels. A large metadata block before the dimensions can cause rejection. The native browser decoder handles orientation. The result is a new canvas with an edge up to 2,048 pixels, preserving aspect ratio without enlarging smaller images. The longest edge cap bounds the canvas to 16 MiB of RGBA pixels. Browser source buffers and temporary decoding surfaces can be substantially larger. Process one image at a time on phones.

The temporary blob URL is revoked on success, decode error or timeout. The return value contains the rendered canvas and its dimensions. The module does not send photos, read GPS information or write a persistent copy. Release the canvas by resetting its dimensions after replacement or closing the photo view. A canvas can still show identifying details visible in the source photograph.

## Verification

Run `node --test docs/photo/decode.test.mjs`. The tests use a real atlas PNG header, constructed container headers, simulated browser dimensions and simulated failures. They exercise orientation handling at the native decoder boundary, format admission, output sizing, failure messages and cleanup. They do not measure native codec support or peak phone memory.

On a physical phone, try an upright portrait whose JPEG stores the long edge horizontally. Confirm it appears upright once, with the same aspect ratio. Try a native HEIC, then an unsupported file. Check that a failed replacement preserves the previous photo. Clear the image and reload to check that it is absent.
