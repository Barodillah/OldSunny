# Hapus tab "H+2 PKT" dari menu panel WhatsApp portal

## Konteks
Di `src/portal/pages/PortalWhatsapp.jsx` ada tab "H+2 PKT" yang diminta
dihapus. Bagian terkait yang terpetakan:
- daftar `tabs` sekitar baris 666-671: `{ key: 'H+2 PKT', label: 'H+2 PKT', count: pktData.length }`
- state `pktData` (sekitar baris 285) dan pengisian `setPktData(json.data.pkt)` (sekitar baris 333)
- percabangan data tabel `activeTab === 'H+2 PKT'` (sekitar baris 683-684)
- percabangan aksi `handlePkt` (sekitar baris 710) dan definisi `handlePkt` (sekitar baris 462-467)
- fungsi `buildPktMessage` (sekitar baris 183) bila hanya dipakai oleh handlePkt

## Tugas
Hapus tab "H+2 PKT" beserta semua kode frontend yang hanya dipakai oleh tab itu
di `src/portal/pages/PortalWhatsapp.jsx`:
1. Entri tab dari daftar `tabs`.
2. State `pktData` dan pengisiannya dari respons `tab=all` (kembalikan
   respons lainnya apa adanya, jangan mengubah bentuk pemakaian data lain).
3. Percabangan data tabel dan percabangan aksi untuk tab itu.
4. `handlePkt` dan `buildPktMessage` BILA tidak dipakai lagi di berkas itu;
   kalau masih dipakai tempat lain di berkas yang sama, biarkan dan catat.
5. Rapikan teks deskripsi di sekitar baris 733 bila menyebut "H+2 PKT" atau
   "survey PKT" sehingga tidak menjanjikan tab yang sudah tidak ada.

## Batasan
- Hanya `src/portal/pages/PortalWhatsapp.jsx`. Jangan menyentuh API Laravel,
  berkas lain, endpoint `tab=all`, dan tab lain (Konfirmasi, H-1, H-30 Menit,
  Pajak STNK, BPKB Ready, Blast Manual) harus utuh.
- Tanpa dependensi baru.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `git diff` hanya memuat `src/portal/pages/PortalWhatsapp.jsx`; tampilkan diff.
2. `grep -n "H+2 PKT\|pktData\|handlePkt\|buildPktMessage" src/portal/pages/PortalWhatsapp.jsx`
   tidak lagi menemukan referensi yang tersisa (atau jelaskan yang sengaja
   dibiarkan dan kenapa).
3. `npm run build` lulus tanpa error.
4. Pastikan tidak ada penggunaan variabel/fungsi yang dihapus di tempat lain:
   `grep -rn "buildPktMessage\|handlePkt" src/` hanya mengembalikan hasil yang
   dijelaskan.
