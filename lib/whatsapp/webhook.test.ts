import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { pesanDariPayload, tandaTanganSah } from "./webhook";

const payload = (messages: object[]) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: "111" },
            contacts: [{ wa_id: "628000", profile: { name: "Rani" } }],
            messages,
          },
        },
      ],
    },
  ],
});

it("hanya menerima isi yang ditandatangani Meta", () => {
  const isi = '{"a":1}';
  const sah = `sha256=${createHmac("sha256", "rahasia").update(isi).digest("hex")}`;
  expect(tandaTanganSah(isi, sah, "rahasia")).toBe(true);
  expect(tandaTanganSah('{"a":2}', sah, "rahasia")).toBe(false);
  expect(tandaTanganSah(isi, sah, "lain")).toBe(false);
  expect(tandaTanganSah(isi, null, "rahasia")).toBe(false);
});

it("membaca teks dan menandai pesan selain teks", () => {
  const pesan = pesanDariPayload(
    payload([
      { id: "a", from: "628000", type: "text", text: { body: "halo" } },
      { id: "b", from: "628000", type: "image", image: { id: "x" } },
      { id: "c", from: "628000", type: "reaction" },
    ]),
  );
  expect(pesan).toEqual([
    { phoneNumberId: "111", dari: "628000", nama: "Rani", id: "a", teks: "halo" },
    { phoneNumberId: "111", dari: "628000", nama: "Rani", id: "b", teks: null },
  ]);
});

it("mengabaikan laporan status kirim", () => {
  expect(pesanDariPayload({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([]);
});

it("mempertahankan ID media dan waktu asli dari kanal WhatsApp", () => {
  const [foto] = pesanDariPayload(payload([{ id: "wa", from: "628000", type: "image",
    image: { id: "1234" }, timestamp: "1798689898" }]));
  expect(foto).toMatchObject({ id: "wa", mediaId: "1234", waktu: new Date(1798689898000).toISOString() });
});
