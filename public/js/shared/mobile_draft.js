/* =====================================================================
 *  PHIẾU NHẬP DỞ TRÊN ĐIỆN THOẠI  —  window.NVNhap
 *  ---------------------------------------------------------------------
 *  Giữ phiếu đang nhập khi người dùng rời màn, khóa máy, hay trình duyệt tự đóng trang. Chỉ nằm trên điện thoại này, chưa gửi gì lên
 *  máy chủ. Mỗi người dùng một bản cho mỗi màn, nên hai người dùng chung máy không thấy phiếu của nhau.
 *  Chữ và số nằm ở localStorage, ảnh nằm ở IndexedDB. Máy không cho lưu (chế độ ẩn danh, đầy bộ nhớ) thì trả false, màn vẫn dùng được.
 *
 *    const kho = NVNhap.mo('nhap-mua-hang', userId)
 *    kho.doc()              → đối tượng đã cất, hoặc null
 *    kho.ghi(o)             → true | false       cất đè; null = xóa (ảnh thì xóa riêng bằng kho.anh.ghi([]))
 *    kho.anh.doc()          → Promise<[File…]>
 *    kho.anh.ghi([File…])   → Promise<true|false>     cất đè cả danh sách
 * ===================================================================== */
(function () {
    'use strict';

    const KHO = 'nvm_nhap', BANG = 'anh';
    let dang = null;                    // Promise<IDBDatabase>
    function moDb() {
        if (!dang) {
            dang = new Promise((ok, bad) => {
                const r = window.indexedDB.open(KHO, 1);
                r.onupgradeneeded = () => r.result.createObjectStore(BANG);
                r.onsuccess = () => ok(r.result);
                r.onerror = () => bad(r.error);
            });
            dang.catch(() => { dang = null; });
        }
        return dang;
    }
    const chay = (kieu, viec) => moDb().then(db => new Promise((ok, bad) => {
        const g = db.transaction(BANG, kieu), r = viec(g.objectStore(BANG));
        g.oncomplete = () => ok(r.result);
        g.onerror = g.onabort = () => bad(g.error);
    }));
    /** iPhone hay cắt kết nối khi trang nằm nền lâu: hỏng thì mở lại rồi làm thêm một lần. */
    const lam = (kieu, viec) => chay(kieu, viec).catch(() => { dang = null; return chay(kieu, viec); });
    const byte = f => (f.arrayBuffer ? f.arrayBuffer() : new Response(f).arrayBuffer());       // cất dạng byte: iPhone đời cũ không cất được File

    window.NVNhap = {
        mo(man, nguoi) {
            const khoa = `nvm_nhap:${man}:${nguoi || 0}`;
            let hang = Promise.resolve();       // các lần đọc, ghi ảnh nối đuôi nhau
            const noi = f => (hang = hang.then(f, f));
            return {
                doc() { try { return JSON.parse(localStorage.getItem(khoa)) || null; } catch (err) { return null; } },
                ghi(o) { try { if (o) localStorage.setItem(khoa, JSON.stringify(o)); else localStorage.removeItem(khoa); return true; } catch (err) { return false; } },
                anh: {
                    doc: () => noi(() => lam('readonly', b => b.get(khoa)).then(ds => (ds || []).map(x => new File([x.byte], x.name, { type: x.type })), () => [])),
                    ghi: ds => noi(() => Promise.all(ds.map(async f => ({ name: f.name, type: f.type, byte: await byte(f) })))
                        .then(luu => lam('readwrite', b => (luu.length ? b.put(luu, khoa) : b.delete(khoa)))).then(() => true, () => false))
                }
            };
        }
    };
})();
