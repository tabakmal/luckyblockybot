"""Render localized Telegram welcome covers using the bundled Orbit artwork and Inter."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
W, H = 1200, 675
fonts = ROOT / 'creative/fonts'
def font(size, bold=False):
    return ImageFont.truetype(str(fonts / ('Inter_700Bold.ttf' if bold else 'Inter_400Regular.ttf')), size)

labels = {
    'en': ('Exchange desk', 'Rates, requests & support'),
    'de': ('Umtauschservice', 'Kurse, Anfragen & Support'),
    'fr': ('Espace d’échange', 'Cours, demandes et assistance'),
    'ru': ('Обмен валют', 'Курс, заявки и поддержка'),
}
art = Image.open(ROOT / 'public/assets/hero-orbit.webp').convert('RGB')
for lang, (title, subtitle) in labels.items():
    canvas = Image.new('RGB', (W, H), '#eee1d6')
    # Full-height artwork with a soft transition into the text area.
    artcrop = ImageOps.fit(art, (700, H), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    canvas.paste(artcrop, (500, 0))
    overlay = Image.new('RGB', (W, H), '#f0e5da')
    mask = Image.new('L', (W, H))
    pixels = mask.load()
    for x in range(W):
        a = 255 if x < 465 else int(255 * max(0, 1 - (x-465)/215) ** 2)
        for y in range(H):
            pixels[x,y] = a
    canvas = Image.composite(overlay, canvas, mask)
    d = ImageDraw.Draw(canvas)
    blue, ink, muted = '#1838b7', '#182044', '#50536a'
    # Paired rings form the brand mark.
    d.ellipse((64, 65, 103, 104), outline=blue, width=7)
    d.ellipse((83, 79, 122, 118), outline=blue, width=7)
    d.text((140, 74), 'Lucky Exchange', font=font(30, True), fill=ink)
    d.rounded_rectangle((66, 203, 121, 210), radius=3, fill=blue)
    size = 57
    while d.textlength(title, font=font(size, True)) > 550:
        size -= 1
    d.text((62, 240), title, font=font(size, True), fill=ink)
    d.text((66, 330), subtitle, font=font(24), fill=muted)
    d.line((66, 570, 405, 570), fill='#b8b1bb', width=2)
    d.text((66, 589), 'LUCKY / ORBIT', font=font(17, True), fill=blue)
    out = ROOT / f'creative/bot/welcome-{lang}.jpg'
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, quality=92, optimize=True, progressive=True)
