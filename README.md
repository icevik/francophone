# Francophone AI

<div align="center">

![Francophone AI](https://img.shields.io/badge/Francophone-AI-blue?style=for-the-badge)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)](https://reactjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=node.js)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**Yapay zeka destekli modern Fransızca öğrenme platformu**

[Demo](#demo) • [Kurulum](#-hızlı-kurulum) • [Özellikler](#-özellikler) • [Katkıda Bulunma](#-katkıda-bulunma)

</div>

---

## 📖 Hakkında

Francophone AI, klasik flashcard sistemi ile yapay zeka destekli konuşma pratiğini birleştiren kapsamlı bir Fransızca öğrenme platformudur. Spaced Repetition System (SRS) algoritması, sesli konuşma pratiği ve kişiselleştirilmiş öğrenme deneyimi sunar.

## 📸 Platform Görüntüleri

<details>
<summary><b>🎴 Kelime Kartları</b></summary>
<br>

![Kelime Kartları](platforma_bakis/kelime_kartlari_sekmesi_v2.png)

</details>

<details>
<summary><b>💬 Konuşma Pratiği</b></summary>
<br>

![Konuşma Sekmesi](platforma_bakis/konusma_sekmesi_v2.png)

</details>

<details>
<summary><b>🎙️ Canlı Konuşma</b></summary>
<br>

![Canlı Konuşma](platforma_bakis/canli_konusma.png)

</details>

<details>
<summary><b>🎭 Senaryolar</b></summary>
<br>

![Senaryolar](platforma_bakis/senaryolar_sekmesi.png)

</details>

<details>
<summary><b>📝 Alıştırmalar</b></summary>
<br>

![Alıştırmalar](platforma_bakis/alistirmalar_v2.png)

</details>

## ✨ Özellikler

### 🎴 Akıllı Flashcard Sistemi
- **SRS Algoritması** - Bilimsel tekrar aralıkları ile kalıcı öğrenme
- **Deck Yönetimi** - Kategorilere göre kart organizasyonu
- **AI ile Kart Oluşturma** - Otomatik kart üretimi
- **İçe/Dışa Aktarma** - CSV/JSON desteği

### 🎙️ Canlı Konuşma Pratiği
- **Google Gemini AI** - Gerçek zamanlı diyalog
- **OpenAI Realtime** - Sesli konuşma modu
- **ElevenLabs TTS** - Doğal ses sentezi
- **Senaryo Bazlı Pratik** - Restoran, seyahat, iş görüşmesi vb.

### 📝 Yazma Pratiği
- **AI Değerlendirmesi** - Gramer ve stil analizi
- **Düzeltme Önerileri** - Detaylı geri bildirim
- **Seviye Uyumu** - A1'den C2'ye adaptif zorluk

### 📊 İlerleme Takibi
- **Detaylı İstatistikler** - Günlük/haftalık raporlar
- **Başarı Rozetleri** - Motivasyon sistemi
- **Öğrenme Grafikleri** - Görsel ilerleme

### 🎯 Alıştırma Modülleri
- Boşluk doldurma
- Çoktan seçmeli
- Eşleştirme
- Dinleme anlama

## 🚀 Hızlı Kurulum

### Gereksinimler
- Node.js 18+
- PostgreSQL 15+
- npm veya yarn

### 1. Projeyi Klonlayın
```bash
git clone https://github.com/icevik/francophone.git
cd francophone
```

### 2. Ortam Değişkenlerini Ayarlayın
```bash
cp .env.example .env
```

`.env` dosyasını düzenleyin:
```env
# API Anahtarları (en az birini doldurun)
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=AIza...
ELEVENLABS_API_KEY=sk_...  # Opsiyonel, TTS için

# Güvenlik
JWT_SECRET=güvenli-bir-secret-oluşturun

# Veritabanı
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/francophone
```

### 3. Bağımlılıkları Yükleyin
```bash
# Backend
cd backend && npm install

# Frontend
cd ../frontend && npm install
```

### 4. Veritabanını Hazırlayın
```bash
cd backend
npx prisma db push
npm run prisma:seed  # Demo veriler (opsiyonel)
```

### 5. Uygulamayı Başlatın
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd frontend && npm run dev
```

🎉 Uygulama http://localhost:5173 adresinde çalışıyor!

**Demo Hesap:** `demo@francophone.ai` / `demo123`

---

## 🐳 Docker ile Kurulum

```bash
# Tüm servisleri başlat
docker-compose up -d

# Logları izle
docker-compose logs -f
```

Uygulama http://localhost adresinde çalışacaktır.

---

## 📁 Proje Yapısı

```
francophone-ai/
├── .env.example          # Ortam değişkenleri şablonu
├── docker-compose.yml    # Docker yapılandırması
├── backend/
│   ├── src/
│   │   ├── routes/       # API endpoint'leri
│   │   ├── services/     # İş mantığı (AI, TTS vb.)
│   │   ├── middleware/   # Auth, validation
│   │   └── server.js     # Ana sunucu
│   ├── prisma/
│   │   ├── schema.prisma # Veritabanı şeması
│   │   └── seed.js       # Demo veriler
│   └── storage/          # Ses dosyaları
└── frontend/
    ├── src/
    │   ├── components/   # React bileşenleri
    │   ├── api/          # API istemcisi
    │   └── styles/       # CSS dosyaları
    └── vite.config.js
```

## 🛠️ Teknoloji Stack

| Katman | Teknolojiler |
|--------|-------------|
| **Frontend** | React 18, Vite, Recharts, Socket.io Client |
| **Backend** | Node.js, Express, Prisma ORM, Socket.io |
| **Veritabanı** | PostgreSQL |
| **AI** | OpenAI GPT-4, Google Gemini, ElevenLabs |
| **Deployment** | Docker, Nginx |

## 🔧 API Anahtarları

| Servis | Amaç | Zorunlu |
|--------|------|---------|
| OpenAI | Chat, alıştırma üretimi | Evet* |
| Google Gemini | Alternatif chat | Evet* |
| ElevenLabs | Ses sentezi | Hayır |

*En az biri gerekli

## 🤝 Katkıda Bulunma

Katkılarınızı bekliyoruz! 

1. Fork yapın
2. Feature branch oluşturun (`git checkout -b feature/yeni-ozellik`)
3. Değişikliklerinizi commit edin (`git commit -m 'Yeni özellik eklendi'`)
4. Push yapın (`git push origin feature/yeni-ozellik`)
5. Pull Request açın

## 📄 Lisans

Bu proje MIT lisansı altında lisanslanmıştır. Detaylar için [LICENSE](LICENSE) dosyasına bakın.

---

<div align="center">

*"Bir lisan bir insan, iki lisan...*
*Vize alabilirseniz Paris, alamazsanız burası da güzel!"* -iskender

</div>
