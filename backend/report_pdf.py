"""Offline, paginated assessment report with embedded fonts."""
import io
import re

from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from .reports import ACTIVE, COLORS, SEVERITIES, _details, _overview

REGULAR, BOLD = "NT-Vera", "NT-Vera-Bold"
pdfmetrics.registerFont(TTFont(REGULAR, "Vera.ttf"))
pdfmetrics.registerFont(TTFont(BOLD, "VeraBd.ttf"))
INK, MUTED, SKY, PAPER = "#0B1018", "#46566B", "#38BDF8", "#EFF5FA"
WIDTH, HEIGHT = A4
EDGE = 46
COLUMN = WIDTH - 2 * EDGE


def _wrap(text, font, size, width):
    """Wrap by glyph width, including unbroken paths. Preserve unknown glyphs as escapes."""
    face = pdfmetrics.getFont(font).face
    text = re.sub(r"\n{4,}", "\n\n\n", text.replace("\r\n", "\n").replace("\r", "\n"))
    for line in text.expandtabs(4).split("\n"):
        buffered, used = "", 0
        for char in line:
            if ord(char) not in face.charToGlyph:
                char = char.encode("unicode_escape").decode("ascii")
            step = pdfmetrics.stringWidth(char, font, size)
            if used + step > width:
                split = buffered.rfind(" ") + 1
                if split < len(buffered) // 2:
                    split = len(buffered)
                yield buffered[:split]
                buffered = buffered[split:]
                used = pdfmetrics.stringWidth(buffered, font, size)
            buffered += char
            used += step
        yield buffered


class Pages:
    def __init__(self):
        self.stream = io.BytesIO()
        self.c = Canvas(self.stream, pagesize=A4, pageCompression=1)
        self.c.setTitle("NullTrace | Assessment report")
        self.c.setAuthor("NullTrace")
        self.page()

    def label(self, x, y, value, font=REGULAR, size=10, color=INK):
        self.c.setFillColor(color)
        self.c.setFont(font, size)
        self.c.drawString(x, y, value)

    def page(self):
        c = self.c
        c.setFillColor(INK)
        c.rect(0, HEIGHT - 58, WIDTH, 58, stroke=0, fill=1)
        c.setFillColor(SKY)
        c.rect(EDGE, HEIGHT - 39, 4, 19, stroke=0, fill=1)
        self.label(EDGE + 13, HEIGHT - 35, "NullTrace", BOLD, 15, "#FFFFFF")
        self.label(WIDTH - 139, HEIGHT - 32, "Assessment report", REGULAR, 9, "#E2E8F0")
        c.setStrokeColor("#CCD8E2")
        c.line(EDGE, 49, WIDTH - EDGE, 49)
        self.label(EDGE, 29, "NullTrace    /    Trace the unseen.", REGULAR, 8, MUTED)
        self.label(WIDTH - 100, 29, f"Page {c.getPageNumber()}", REGULAR, 8, MUTED)
        self.y = HEIGHT - 84

    def room(self, amount):
        if self.y - amount < 65:
            self.c.showPage()
            self.page()

    def block(self, value, font=REGULAR, size=10, color=INK, shade=False, indent=0):
        lead = size * (1.32 if shade else 1.48)
        for line in _wrap(value, font, size, COLUMN - indent * 2):
            self.room(lead)
            if shade:
                self.c.setFillColor(PAPER)
                self.c.rect(EDGE, self.y - lead, COLUMN, lead, stroke=0, fill=1)
            self.label(EDGE + indent, self.y - size - 1, line, font, size, color)
            self.y -= lead
        self.y -= 4

    def distribution(self, severity):
        self.room(94)
        self.block("Severity distribution", BOLD, 12)
        for i, ((key, count), color) in enumerate(zip(severity.items(), COLORS)):
            x = EDGE + i * (COLUMN + 8) / len(COLORS)
            self.c.setFillColor(color)
            self.c.rect(x, self.y - 6, (COLUMN + 8) / len(COLORS) - 8, 2.5, stroke=0, fill=1)
            self.label(x, self.y - 23, key, BOLD, 9, color)
            self.label(x, self.y - 47, str(count), BOLD, 18)
        self.y -= 60


def render_pdf(report):
    p = Pages()
    a, repo = report["assessment"], report["repository"]
    p.block(repo["name"], BOLD, 21)
    p.block(f'{a["revision"]}  ·  {a["created_at"]}', REGULAR, 10, MUTED)
    p.block(f'Assessment {a["id"]}', REGULAR, 9, MUTED)
    p.y -= 15
    p.distribution(report["severity"])
    for key, body in _overview(report):
        p.room(66)
        p.y -= 10
        p.block(key, BOLD, 12)
        p.block(body)
    rank = 0
    for i, f in enumerate(report["findings"], 1):
        if f["status"] in ACTIVE:
            rank += 1
            title = " ".join(f["title"].split())
            p.block(f'{rank}.   {f["severity"]}   /   {title}   (#{i})', REGULAR, 9)
    for i, f in enumerate(report["findings"], 1):
        p.room(335)
        p.y -= 19
        color = COLORS[SEVERITIES.index(f["severity"])]
        p.block(f'#{i}    /    {f["severity"]}    /    {f["status"]}', BOLD, 10, color)
        p.block(" ".join(f["title"].split()), BOLD, 13)
        for key, body in _details(f):
            evidence = key == "Source evidence"
            p.room(44)
            p.y -= 4
            p.block(key, BOLD, 9, MUTED)
            p.block(body, size=8.5 if evidence else 9, shade=evidence, indent=6 if evidence else 0)
    p.c.save()
    return p.stream.getvalue()
