# Phone and desktop testing

[日本語版](DEVICE_TESTING_JA.md)

Use a trusted HTTPS address reachable from both devices. For a local test,
connect the host computer and phone to the same Wi-Fi. Obtain a development
certificate whose subject alternative name includes the host's Wi-Fi IP address.
Keep the leaf certificate and key outside the repository. If using a development
CA such as mkcert, share only the public root certificate with the phone, and
remove that temporary trust after testing. [mkcert instructions](https://github.com/FiloSottile/mkcert#mobile-devices)

For iPhone Safari, follow Apple's instructions for trusting the installed root
certificate for TLS. For Android Chrome, use a browser-trusted development CA
where supported by the device policy, or test with an approved publicly trusted
HTTPS endpoint. Stop the run if the browser shows a certificate warning.
[Apple certificate trust instructions](https://support.apple.com/en-us/102390)

```sh
python3 web_server.py --host 192.168.1.50 --port 8443 \
  --tls-cert /path/to/server-cert.pem --tls-key /path/to/server-key.pem
```

Replace `192.168.1.50` with the host's Wi-Fi IPv4 address and open
`https://192.168.1.50:8443/` on the PC using that same replacement.
The QR code uses the address of the page open on the PC. The Three.js and QR
scripts require internet access to the CDN.

1. Scan the QR, compare the six-digit codes, and approve. Confirm that the
   phone view updates while inserting and withdrawing with the PC.
2. Enable motion and grant permission. Hold the phone in a comfortable pose
   and reset neutral. Check up/down, left/right, and twist independently.
3. Turn Wi-Fi off temporarily on the phone. Continue PC navigation and check
   that the previous phone angle no longer overrides PC controls. Restore
   Wi-Fi and check that the phone view and motion return to the same session.
4. Reset neutral on the PC. Confirm that the old angle does not reappear.
   Then regenerate the QR and verify that the old phone session ends.
5. Record device and OS, browser version, language, network type, and the
   result of each step. Collect separate results for iPhone Safari, Android
   Chrome, and the desktop browsers being tested on Mac or Windows.
