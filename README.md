# Parch

A private PDF toolkit and reader for the desktop. Everything runs on your computer: files are never uploaded.

## What it does

- **Read and print** PDFs of any sheet size, from Letter and Ledger to ARCH D (24 × 36 in) and ARCH E, at actual size, fit to sheet, or tiled across smaller sheets.
- **Organize:** merge, split, reorder, rotate, extract, remove and resize pages.
- **Edit:** add text, drawings, highlights, shapes, images and signatures; redact; fill forms; watermark; page numbers; crop; metadata.
- **Convert:** PDF to images, images to PDF, PDF to text, OCR (English).
- **Optimize and secure:** compress, grayscale, password-protect, unlock.

## Install

Download the latest installer from the **Releases** page of this repository.

- **Windows:** run `Parch Setup x.y.z.exe`. The installer is not code-signed, so Windows shows "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **Mac:** open the `.dmg` (`arm64` for Apple silicon, `x64` for Intel) and drag Parch to Applications. The app is not notarized, so the first launch is blocked. Open **System Settings → Privacy & Security**, scroll down and choose **Open Anyway**.

To open PDFs in Parch by double-clicking, set it as the default app for `.pdf` files in your system settings.

## Printing large sheets

1. Open the PDF and choose **Print** (Ctrl/Cmd + P).
2. Pick the printer and the sheet size. For scaled drawings keep **Actual size**.
3. Parch hands the job to the system print dialog. Confirm the paper or roll there and make sure any driver option named "fit to page" or "scale" is off.

Check a new printer once with a drawing that has a scale bar before trusting it for scaled output.

## Develop

```bash
npm install
```

```bash
npm start
```

## Test

```bash
npm test
```

See [SECURITY.md](SECURITY.md) for the security design and its limits.

## Release

Bump `version` in `package.json` and push to `main`. GitHub Actions runs the tests, then creates release `v<version>` and attaches the Windows and Mac installers. Pushes that leave the version unchanged publish nothing.

## Built with

Electron, pdf.js, pdf-lib (Cantoo fork), Tesseract.js, and the Geist and Caveat typefaces. Each is used under its own open-source licence.
