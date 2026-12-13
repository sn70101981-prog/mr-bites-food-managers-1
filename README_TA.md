# Mr.Bites Food Manager – தொடங்குவது எப்படி?

இது Mr.Bites உணவகத்திற்கான ஆரம்ப முழு-stack POS project. Mobile-friendly website, billing, menu, stock, sales, reports, staff login ஆகியவை இதில் உள்ளன.

## 1. முதலில் கணினியில் இயக்குவது
1. Node.js 20 அல்லது அதற்கு மேல் install செய்யவும்.
2. இந்த project folder-ல் Terminal திறக்கவும்.
3. `npm install` என்று இயக்கவும்.
4. `npm start` என்று இயக்கவும்.
5. Browser-ல் `http://localhost:3000` திறக்கவும்.

## 2. முதல் Login
- Username: `admin`
- Password: `ChangeMe123!`

**முதல் login செய்த உடனே பாதுகாப்பான புதிய admin password அமைக்கவும்.** இந்த starter-ல் password மாற்றும் screen இன்னும் சேர்க்கப்படவில்லை; deploy செய்வதற்கு முன் password-change வசதி மற்றும் strong session secret சேர்க்க வேண்டும். ஆரம்ப demo login-ஐ internet-ல் அப்படியே வெளியிட வேண்டாம்.

## 3. GitHub-க்கு Upload (iPhone)
1. ZIP-ஐ iPhone Files app-ல் Save செய்யவும்.
2. Files app-ல் ZIP-ஐ ஒருமுறை tap செய்து unzip செய்யவும்.
3. Safari-ல் உங்கள் GitHub repository திறக்கவும்.
4. Add file → Upload files தேர்வு செய்யவும்.
5. unzip செய்த folder-க்குள் உள்ள files/folders அனைத்தையும் தேர்வு செய்து upload செய்யவும்.
6. Commit changes அழுத்தவும்.

## 4. முக்கியம் – Live deploy
இந்த project SQLite database பயன்படுத்துகிறது. Render போன்ற hosting-ல் persistent disk இணைக்காமல் deploy செய்தால் database data அழியலாம். Live shop-க்கு முன் persistent disk, HTTPS, strong SESSION_SECRET, admin password change, automated backups, tax/GST invoice requirements ஆகியவற்றை அமைக்க வேண்டும். பல கடைகள் (multi-tenant) வேண்டுமெனில் தனி tenant/account isolation உருவாக்க வேண்டும்.

## 5. இப்போது உள்ள அம்சங்கள்
- Admin / staff login
- Food menu add/edit/delete
- POS cart மற்றும் cash/UPI/card payment selection
- Sale invoice print
- Stock sale-க்கு ஏற்ப குறைதல்
- Sales history
- Daily / all-time sales totals
- Low-stock count
- Staff account creation

## 6. இன்னும் production-க்கு முன் சேர்க்க வேண்டியவை
GST configuration, discounts, refunds/voids, purchase & supplier stock-in, expense tracking, shift closing, audit log, password reset, role permissions, cloud database/backups, PDF invoice, multi-branch support, security review. தற்போதைய print invoice ஒரு basic receipt மட்டுமே; GST-compliant invoice என்று கருத வேண்டாம்.
