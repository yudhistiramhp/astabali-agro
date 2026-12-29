<script setup lang="ts">
import type { Invoice } from '~/utils/invoice'
import { paginate, type Page } from '~/utils/paginate'

const props = defineProps<{ invoice: Invoice }>()

const MIN_ROWS = 17
const PAGE_HEIGHT = 1122 // A4 pada lebar 794px
const PAD_BOTTOM = 32
const SAFETY = 6
const rows = computed(() => props.invoice.items.filter((i) => i.name || i.qty || i.price))
const t = computed(() => totals(props.invoice))

const root = ref<HTMLElement>()
const layout = ref<Page[] | null>(null) // null = sedang diukur
// Saat mengukur: semua item dalam 1 halaman + 1 baris kosong sebagai contoh tinggi
const pages = computed<Page[]>(() => layout.value ?? [{ start: 0, end: rows.value.length, blanks: 1 }])

let run = 0
async function repaginate() {
  const id = ++run
  layout.value = null
  await nextTick()
  // Tunggu font dan logo supaya tinggi yang diukur sudah benar
  await document.fonts.ready
  await Promise.all(Array.from(root.value?.querySelectorAll('img') ?? [], (img) => img.decode().catch(() => {})))
  if (id !== run || !root.value) return

  const table = root.value.querySelector<HTMLTableElement>('table.items')!
  const trs = Array.from(table.tBodies[0]!.rows)
  const sample = trs.pop()!
  const all = [...trs, sample]

  const ukuran = {
    rows: trs.map((tr, i) => all[i + 1]!.offsetTop - tr.offsetTop),
    blank: sample.offsetHeight,
    bottom: root.value.querySelector<HTMLElement>('.bottom')!.offsetHeight,
    available: PAGE_HEIGHT - PAD_BOTTOM - SAFETY - table.offsetTop - table.tHead!.offsetHeight,
    minRows: MIN_ROWS,
  }

  // Cek hasil yang benar-benar tampil: kalau ada halaman yang kepenuhan,
  // kurangi ruangnya lalu bagi ulang supaya baris terakhir pindah halaman
  for (let coba = 0; coba < 20; coba++) {
    layout.value = paginate(ukuran)
    await nextTick()
    if (id !== run || !root.value) return

    const lebih = Math.max(
      ...Array.from(root.value.querySelectorAll<HTMLElement>('.paper'), (paper) => {
        const last = paper.lastElementChild as HTMLElement
        return last.offsetTop + last.offsetHeight - (PAGE_HEIGHT - PAD_BOTTOM)
      }),
    )
    if (lebih <= 0) break
    ukuran.available -= Math.max(lebih, 24) // minimal setinggi 1 baris
  }
}

onMounted(repaginate)
watch(() => props.invoice, repaginate, { deep: true })
defineExpose({ repaginate })
</script>

<template>
  <div ref="root" class="pages">
    <div v-for="(page, p) in pages" :key="p" class="paper" :class="{ measuring: !layout }">
      <div class="head">
        <div class="brand">
          <img src="/logo.png" alt="Astabali Agro" class="logo" />
          <div class="brand-name">{{ BUSINESS.name }}</div>
        </div>
        <div class="title">INVOICE</div>
      </div>
      <div class="contact">
        <div>{{ BUSINESS.address }}</div>
        <div>Phone: {{ BUSINESS.phone }}</div>
        <div>Email : {{ BUSINESS.email }}</div>
      </div>

      <div class="meta">
        <div class="meta-left">
          <div class="bar">BILL TO</div>
          <div class="val">{{ invoice.customer }}</div>
        </div>
        <div class="meta-right">
          <div class="meta-row bar">
            <div class="c1">INVOICE #</div>
            <div class="c2">DATE</div>
          </div>
          <div class="meta-row val bold">
            <div class="c1">{{ invoice.number }}</div>
            <div class="c2">{{ fmtDate(invoice.date) }}</div>
          </div>
          <div class="meta-row bar" style="margin-top: 18px">
            <div class="c1"></div>
            <div class="c2">Due Date</div>
          </div>
          <div class="meta-row val bold">
            <div class="c1"></div>
            <div class="c2">{{ fmtDate(invoice.dueDate) }}</div>
          </div>
        </div>
      </div>

      <table class="items">
        <thead>
          <tr>
            <th class="l">DESCRIPTION</th>
            <th class="c qty">QTY</th>
            <th class="c price">UNIT PRICE</th>
            <th class="c amt">AMOUNT</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(it, idx) in rows.slice(page.start, page.end)" :key="page.start + idx">
            <td>{{ it.name }} ({{ it.unit }})</td>
            <td class="c">{{ itemFactor(it) < 1 ? fmtNum(it.qty || 0) : fmtQty(it.qty || 0) }}</td>
            <td class="r">{{ fmtNum(it.price || 0) }}</td>
            <td class="r">{{ fmtNum(itemAmount(it)) }}</td>
          </tr>
          <tr v-for="n in page.blanks" :key="'b' + n">
            <td>&nbsp;</td>
            <td></td>
            <td></td>
            <td class="r">-</td>
          </tr>
        </tbody>
      </table>

      <div v-if="p === pages.length - 1" class="bottom">
        <div class="foot">
          <div class="foot-left">
            <div class="thanks">Thank you for your business!</div>
            <div class="pay">Payment Method :</div>
            <div class="pay">{{ BUSINESS.payment }}</div>
          </div>
          <div class="foot-right">
            <div class="line"><span>SUBTOTAL</span><span>{{ fmtNum(t.subtotal) }}</span></div>
            <div class="line"><span>TAX RATE</span><span>{{ invoice.taxRate ? invoice.taxRate + '%' : '' }}</span></div>
            <div class="line"><span>TAX</span><span>{{ t.tax ? fmtNum(t.tax) : '-' }}</span></div>
            <div class="total"><span>TOTAL</span><span>{{ fmtRp(t.total) }}</span></div>
          </div>
        </div>

        <div class="closing">
          <div>If you have any questions about this invoice, please contact</div>
          <div class="bold">Contact {{ BUSINESS.contact }} at {{ BUSINESS.phone }} or {{ BUSINESS.email }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.paper {
  --navy: #17426f;
  width: 794px;
  box-sizing: border-box;
  padding: 40px 48px 32px;
  height: 1122px; /* tepat 1 halaman A4 */
  position: relative;
  overflow: hidden;
  background: #fff;
  color: #111;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 12px;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
.pages { display: flex; flex-direction: column; gap: 16px; width: 794px; }
.paper.measuring { height: auto; }
.bottom { display: flow-root; }
.head { display: flex; justify-content: space-between; align-items: flex-start; position: relative; }
.brand { display: flex; align-items: center; gap: 26px; }
.logo { width: 76px; height: auto; }
.brand-name { font-size: 30px; font-weight: 700; color: var(--navy); }
.title { font-size: 42px; color: var(--navy); margin-top: 10px; }

.contact { font-weight: 700; line-height: 1.55; margin-top: 4px; }

.meta { display: flex; justify-content: space-between; margin-top: 26px; }
.meta-left { width: 49%; }
.meta-right { width: 49%; }
.bar { background: var(--navy); color: #fff; font-weight: 700; padding: 4px 8px; }
.val { padding: 4px 8px; }
.bold { font-weight: 700; }
.meta-row { display: flex; }
.meta-row .c1 { width: 45%; }
.meta-row .c2 { width: 55%; }

.items { width: 100%; border-collapse: collapse; margin-top: 24px; }
.items th { background: var(--navy); color: #fff; padding: 6px 8px; font-size: 12px; }
.items td { border: 1px dotted #000; padding: 4px 8px; height: 17px; }
.items .l { text-align: left; }
.items .c { text-align: center; }
.items .r { text-align: right; }
.items .qty { width: 8%; }
.items .price { width: 22%; }
.items .amt { width: 30%; }

.foot { display: flex; margin-top: 4px; }
.foot-left { width: 48%; padding-top: 6px; }
.thanks { color: var(--navy); font-weight: 700; font-style: italic; text-align: center; margin-bottom: 8px; width: 60%; }
.pay { padding: 3px 8px; }
.foot-right { width: 52%; }
.line { display: flex; justify-content: space-between; padding: 6px 8px 6px 14px; }
.total {
  display: flex; justify-content: space-between; align-items: center;
  background: var(--navy); color: #fff; font-weight: 700; font-size: 20px; padding: 6px 10px 6px 18px; margin-top: 4px;
}
.closing { text-align: center; margin-top: 28px; line-height: 1.9; }
</style>