import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import QRCode from "qrcode";

import {
  buildGuestCallUrl,
  eventQrPacketFilename,
  guestCallPdfFilename,
} from "./callLinks";

export type PrintableRoomCallSign = {
  roomName: string;
  callToken: string;
  eventName: string;
  zoneName?: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function locationLine(sign: PrintableRoomCallSign): string {
  if (sign.zoneName?.trim()) {
    return `${sign.zoneName.trim()} · ${sign.roomName}`;
  }
  return sign.roomName;
}

function buildSignPageBody(
  sign: PrintableRoomCallSign,
  callUrl: string,
  qrSvg: string,
): string {
  const location = escapeHtml(locationLine(sign));
  const eventName = escapeHtml(sign.eventName);
  const url = escapeHtml(callUrl);

  return `
    <p class="brand">AV Call Button</p>
    <h1 class="headline">Need AV help?</h1>
    <p class="event">${eventName}</p>
    <p class="location">${location}</p>
    <div class="qr">${qrSvg}</div>
    <p class="hint">Scan with your phone camera</p>
    <p class="url">${url}</p>`;
}

const SIGN_STYLES = `
  @page { size: letter; margin: 28mm 20mm; }
  body {
    font-family: -apple-system, Helvetica, Arial, sans-serif;
    text-align: center;
    color: #111;
    margin: 0;
  }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .brand { font-size: 14px; color: #666; margin-bottom: 24px; }
  .headline { font-size: 34px; font-weight: 700; margin: 0 0 16px; }
  .event { font-size: 18px; margin: 0 0 10px; }
  .location { font-size: 24px; font-weight: 700; margin: 0 0 28px; }
  .qr { width: 280px; height: 280px; margin: 0 auto 20px; }
  .qr svg { width: 100%; height: 100%; }
  .hint { font-size: 16px; margin: 0 0 10px; }
  .url { font-size: 12px; color: #555; word-break: break-all; }
`;

function wrapHtml(body: string): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>${SIGN_STYLES}</style>
  </head>
  <body>
    ${body}
  </body>
</html>`;
}

async function qrSvgForSign(sign: PrintableRoomCallSign): Promise<{
  callUrl: string;
  qrSvg: string;
}> {
  const callUrl = buildGuestCallUrl(sign.callToken);
  // SVG works in RN; toDataURL needs a canvas (DOM/Node only).
  const qrSvg = await QRCode.toString(callUrl, {
    type: "svg",
    width: 800,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  return { callUrl, qrSvg };
}

async function sharePdfFromHtml(
  html: string,
  dialogTitle: string,
): Promise<void> {
  const file = await Print.printToFileAsync({ html });

  if (!(await Sharing.isAvailableAsync())) {
    await Print.printAsync({ html });
    return;
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: "application/pdf",
    dialogTitle,
    UTI: "com.adobe.pdf",
  });
}

/** Build a printable room sign and open the system share sheet. */
export async function sharePrintableRoomCallPdf(
  sign: PrintableRoomCallSign,
): Promise<void> {
  const { callUrl, qrSvg } = await qrSvgForSign(sign);
  const html = wrapHtml(buildSignPageBody(sign, callUrl, qrSvg));
  await sharePdfFromHtml(html, guestCallPdfFilename(sign.roomName));
}

/**
 * One page per room — share/print packet for install day.
 * Pass rooms in display order (zone → room).
 */
export async function shareEventQrPacketPdf(params: {
  eventName: string;
  rooms: PrintableRoomCallSign[];
}): Promise<void> {
  if (params.rooms.length === 0) {
    throw new Error("No rooms to include in the QR packet.");
  }

  const pages: string[] = [];
  for (const sign of params.rooms) {
    const { callUrl, qrSvg } = await qrSvgForSign(sign);
    pages.push(
      `<div class="page">${buildSignPageBody(sign, callUrl, qrSvg)}</div>`,
    );
  }

  const html = wrapHtml(pages.join("\n"));
  await sharePdfFromHtml(html, eventQrPacketFilename(params.eventName));
}
