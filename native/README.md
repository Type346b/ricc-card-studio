# Native module

The release PC package contains `sensitive_native.dll`, which decrypts the
AES-256-GCM lexicon and performs matching without exposing the word list to
Python.

The public source tree intentionally does not contain:

- the AES key material
- the encrypted lexicon
- the private native loader source

These are distributed only inside the release binaries.
