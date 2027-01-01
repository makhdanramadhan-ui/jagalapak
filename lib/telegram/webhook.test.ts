import { expect, it } from "vitest";
import { bacaUpdateTelegram, tokenRahasiaSah } from "./webhook";

it("memverifikasi secret token webhook secara aman", () => {
  expect(tokenRahasiaSah("rahasia-123", "rahasia-123")).toBe(true);
  expect(tokenRahasiaSah("salah", "rahasia-123")).toBe(false);
  expect(tokenRahasiaSah(null, "rahasia-123")).toBe(false);
});

it("mengenali perintah /start dengan slug toko", () => {
  const hasil = bacaUpdateTelegram({
    message: {
      message_id: 10,
      chat: { id: 12345, type: "private" },
      from: { first_name: "Dita", last_name: "Sari" },
      text: "/start kue-bunda",
    },
  });
  expect(hasil).toEqual({
    jenis: "mulai",
    id: "tg_12345_10",
    chatId: "12345",
    nama: "Dita Sari",
    slug: "kue-bunda",
  });
});

it("membaca pesan teks dan foto terbesar dari chat pribadi", () => {
  const hasil = bacaUpdateTelegram({
    message: {
      message_id: 11,
      date: 1735689600,
      chat: { id: 12345, type: "private" },
      from: { username: "pembeli" },
      photo: [{ file_id: "kecil" }, { file_id: "besar" }],
    },
  });
  expect(hasil).toMatchObject({
    jenis: "pesan",
    id: "tg_12345_11",
    chatId: "12345",
    nama: "@pembeli",
    fileId: "besar",
    teks: null,
  });
});

it("mengabaikan pesan grup dan bot", () => {
  expect(
    bacaUpdateTelegram({
      message: { message_id: 1, chat: { id: -99, type: "group" }, text: "halo" },
    }),
  ).toBeNull();
  expect(
    bacaUpdateTelegram({
      message: { message_id: 2, chat: { id: 1, type: "private" }, from: { is_bot: true }, text: "halo" },
    }),
  ).toBeNull();
});
