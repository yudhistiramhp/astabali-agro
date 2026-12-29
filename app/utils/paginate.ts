export interface Page {
  start: number // index item pertama di halaman ini
  end: number // index setelah item terakhir
  blanks: number // baris kosong tambahan
}

interface Ukuran {
  rows: number[] // tinggi tiap baris item (px)
  blank: number // tinggi satu baris kosong
  bottom: number // tinggi total + pembayaran + penutup
  available: number // ruang di bawah header tabel pada tiap halaman
  minRows: number
}

export const paginate = ({ rows, blank, bottom, available, minRows }: Ukuran): Page[] => {
  const pages: Page[] = []
  let start = 0
  let used = 0

  rows.forEach((h, i) => {
    if (used + h > available && i > start) {
      pages.push({ start, end: i, blanks: 0 })
      start = i
      used = 0
    }
    used += h
  })

  // Bagian total tidak muat: pindah ke halaman baru bersama 1 item terakhir
  if (used + bottom > available && rows.length - start > 1) {
    pages.push({ start, end: rows.length - 1, blanks: 0 })
    start = rows.length - 1
    used = rows[start]!
  }

  // Baris kosong hanya untuk invoice yang cukup 1 halaman
  const blanks = pages.length
    ? 0
    : Math.max(0, Math.min(minRows - rows.length, Math.floor((available - used - bottom) / blank)))

  pages.push({ start, end: rows.length, blanks })
  return pages
}