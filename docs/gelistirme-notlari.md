# Kapalı Kart

Yayın adresi: https://kapali-zarf.kapalizarf.workers.dev (Cloudflare Worker adı: `kapali-zarf`)

## Dosyalar

- `src/worker.js`: sunucu. İstekleri karşılar, odaları (`Room`) ve bildirim kayıtlarını (`Person`) Durable Object olarak tutar.
- `src/push.js`: bildirimlerin şifrelenmesi ve gönderilmesi
- `src/bank.js`: hazır sorular (`arkadas` ve `aile`)
- `src/index.html`, `src/style.css`, `src/app.js`: oyuncunun gördüğü sayfa. Kart deseni `app.js` içindeki `BACK` çizimidir (SVG).
- `src/sw.js`: telefonda bildirimi gösteren dosya
- `src/icon.png`: uygulama simgesi. Sitede `/vitray.png` adresinden sunulur.
- `build.mjs`: hepsini tek dosyada toplar, sonuç `dist/worker.js`
- `wrangler.jsonc`: Cloudflare ayarları

## Komutlar

Node.js 22 veya üstü gerekir.

```
npm ci            # araçları kurar
npm run dev       # kendi bilgisayarında çalıştırır
npm run deploy    # derler ve canlı siteyi günceller
```

İlk yayından önce `npx wrangler login` ile Cloudflare hesabına giriş yap.

`wrangler.jsonc` içindeki `migrations` satırlarını silme ya da değiştirme. Yeni bir Durable Object sınıfı eklenirse sona yeni bir `tag` eklenir.

## Gizli anahtar

Projede elle girilecek gizli anahtar yok. Bildirim (VAPID) anahtarını Worker ilk ihtiyaçta kendisi üretir ve Cloudflare'de, `PEOPLE` içindeki `vapid` adlı kayıtta saklar. Başka bir hesaba ya da başka bir Worker adına kurulursa yeni anahtar üretilir ve oyuncuların bildirimlere yeniden izin vermesi gerekir.

Yazı tipleri (Grenze ve Grenze Gotisch) jsDelivr'den yüklenir, pakette değildir.
