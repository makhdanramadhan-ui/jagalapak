import { describe, expect, it } from "vitest";
import { pilihanJam, rentangJam } from "../jam";

describe("rentangJam", () => {
  it.each([
    ["Senin-Sabtu, 08.00-17.00", "08:00", "17:00"],
    ["Setiap hari jam 7 sampai 15", "07:00", "15:00"],
    ["Senin-Jumat 08:00-12:00, 13:00-16:30 WIB", "08:00", "16:30"],
  ])("membaca %s", (teks, buka, tutup) => {
    expect(rentangJam(teks)).toEqual({ buka, tutup });
  });

  it.each(["", "Setiap hari", "Senin-Sabtu, 8 pagi sampai 5 sore", "22.00-02.00", "08.00-99.00"])("tidak menebak dari: %s", (teks) => {
    expect(rentangJam(teks)).toBeNull();
  });
});

it("menyediakan pilihan jam dari buka sampai tutup", () => {
  expect(pilihanJam("Senin, 08.00-09.30")).toEqual(["08:00", "08:30", "09:00", "09:30"]);
});
