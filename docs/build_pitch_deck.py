#!/usr/bin/env python3
"""Generate iwulo unified seed VC pitch deck (14 slides + 3 appendix)."""

import os
from pathlib import Path

from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

DOCS = Path(__file__).resolve().parent

# Brand
PURPLE = RGBColor(0x7C, 0x3A, 0xED)
GOLD = RGBColor(0xFA, 0xCC, 0x15)
NAVY = RGBColor(0x1E, 0x1B, 0x4B)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
GREY = RGBColor(0x6B, 0x72, 0x80)
LIGHT_PURPLE = RGBColor(0xF5, 0xF3, 0xFF)
DARK_TEXT = RGBColor(0x1F, 0x29, 0x37)
CYAN = RGBColor(0x06, 0xB6, 0xD4)
LIGHT_GREY = RGBColor(0xE5, 0xE7, 0xEB)

FONT_HEADING = "Segoe UI Semibold"
FONT_BODY = "Segoe UI"
SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)


def set_slide_bg(slide, color=WHITE):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_footer_bar(slide, text="iwulo.app · Pre-seed · June 2026 · founders@iwulo.app"):
    bar = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(0), SLIDE_H - Inches(0.45), SLIDE_W, Inches(0.45)
    )
    bar.fill.solid()
    bar.fill.fore_color.rgb = NAVY
    bar.line.fill.background()
    p = bar.text_frame.paragraphs[0]
    p.text = text
    p.font.size = Pt(9)
    p.font.color.rgb = WHITE
    p.font.name = FONT_BODY
    p.alignment = PP_ALIGN.CENTER


def add_title_block(slide, headline, sub=None, y=Inches(0.55), size=30):
    box = slide.shapes.add_textbox(Inches(0.7), y, Inches(12.0), Inches(1.1))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = headline
    p.font.size = Pt(size)
    p.font.bold = True
    p.font.color.rgb = PURPLE
    p.font.name = FONT_HEADING
    if sub:
        p2 = tf.add_paragraph()
        p2.text = sub
        p2.font.size = Pt(16)
        p2.font.color.rgb = DARK_TEXT
        p2.font.name = FONT_BODY
        p2.space_before = Pt(6)


def add_accent_line(slide, y=Inches(1.45)):
    line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.7), y, Inches(1.2), Inches(0.06))
    line.fill.solid()
    line.fill.fore_color.rgb = GOLD
    line.line.fill.background()


def add_source_footnote(slide, text):
    box = slide.shapes.add_textbox(Inches(0.7), SLIDE_H - Inches(0.85), Inches(12.0), Inches(0.35))
    p = box.text_frame.paragraphs[0]
    p.text = text
    p.font.size = Pt(8)
    p.font.color.rgb = GREY
    p.font.name = FONT_BODY


def add_bullets(slide, items, x=Inches(0.8), y=Inches(1.7), w=Inches(6.2), size=14):
    box = slide.shapes.add_textbox(x, y, w, Inches(4.5))
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = item
        p.font.size = Pt(size)
        p.font.color.rgb = DARK_TEXT
        p.font.name = FONT_BODY
        p.space_after = Pt(8)


def add_table(slide, headers, rows, x=Inches(0.8), y=Inches(2.0), w=Inches(11.7)):
    tbl_shape = slide.shapes.add_table(len(rows) + 1, len(headers), x, y, w, Inches(0.38 * (len(rows) + 2)))
    table = tbl_shape.table
    for j, h in enumerate(headers):
        cell = table.cell(0, j)
        cell.text = h
        for p in cell.text_frame.paragraphs:
            p.font.bold = True
            p.font.size = Pt(11)
            p.font.color.rgb = WHITE
            p.font.name = FONT_BODY
        cell.fill.solid()
        cell.fill.fore_color.rgb = PURPLE
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            cell = table.cell(i + 1, j)
            cell.text = str(val)
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(10)
                p.font.color.rgb = DARK_TEXT
                p.font.name = FONT_BODY
            if i % 2 == 0:
                cell.fill.solid()
                cell.fill.fore_color.rgb = LIGHT_PURPLE


def add_three_columns(slide, columns, y=Inches(1.75)):
    col_w = Inches(3.7)
    gap = Inches(0.25)
    for i, (title, body) in enumerate(columns):
        x = Inches(0.8) + i * (col_w + gap)
        hdr = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, col_w, Inches(0.5))
        hdr.fill.solid()
        hdr.fill.fore_color.rgb = PURPLE
        hdr.line.fill.background()
        p = hdr.text_frame.paragraphs[0]
        p.text = title
        p.font.size = Pt(13)
        p.font.bold = True
        p.font.color.rgb = WHITE
        p.font.name = FONT_HEADING
        p.alignment = PP_ALIGN.CENTER
        body_box = slide.shapes.add_textbox(x, y + Inches(0.58), col_w, Inches(3.5))
        bp = body_box.text_frame.paragraphs[0]
        bp.text = body
        bp.font.size = Pt(11)
        bp.font.color.rgb = DARK_TEXT
        bp.font.name = FONT_BODY
        body_box.text_frame.word_wrap = True


def add_image(slide, path, left, top, width, height=None):
    if path and Path(path).exists():
        if height:
            slide.shapes.add_picture(str(path), left, top, width=width, height=height)
        else:
            slide.shapes.add_picture(str(path), left, top, width=width)
        return True
    return False


def add_h_bar_comparison(slide, labels, values, colors, x, y, w, h, max_val=70):
    """Simple horizontal bar chart using shapes."""
    row_h = h / len(labels)
    scale = (w - Inches(1.2)) / max_val
    for i, (label, val, color) in enumerate(zip(labels, values, colors)):
        ly = y + i * row_h + Inches(0.08)
        lbl = slide.shapes.add_textbox(x, ly, Inches(1.1), row_h)
        lp = lbl.text_frame.paragraphs[0]
        lp.text = label
        lp.font.size = Pt(10)
        lp.font.name = FONT_BODY
        lp.font.color.rgb = DARK_TEXT
        bar_w = int(val * scale)
        bar = slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, x + Inches(1.15), ly + Inches(0.05), bar_w, row_h - Inches(0.15)
        )
        bar.fill.solid()
        bar.fill.fore_color.rgb = color
        bar.line.fill.background()
        vp = slide.shapes.add_textbox(x + Inches(1.15) + bar_w + Inches(0.08), ly, Inches(0.5), row_h)
        vpp = vp.text_frame.paragraphs[0]
        vpp.text = f"{val}%"
        vpp.font.size = Pt(11)
        vpp.font.bold = True
        vpp.font.color.rgb = PURPLE if color == PURPLE else GREY
        vpp.font.name = FONT_BODY


def add_tam_expansion(slide, x, y):
    """$2.5B -> $20B visual."""
    for label, val, accent in [("2024 TAM", "$2.5B", GREY), ("2034 TAM", "$20B", PURPLE)]:
        box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, Inches(2.2), Inches(1.1))
        box.fill.solid()
        box.fill.fore_color.rgb = LIGHT_PURPLE if accent == PURPLE else LIGHT_GREY
        box.line.color.rgb = accent
        tf = box.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = val
        p.font.size = Pt(22)
        p.font.bold = True
        p.font.color.rgb = accent
        p.alignment = PP_ALIGN.CENTER
        p2 = tf.add_paragraph()
        p2.text = label
        p2.font.size = Pt(10)
        p2.font.color.rgb = GREY
        p2.alignment = PP_ALIGN.CENTER
        x += Inches(2.6)
    arr = slide.shapes.add_textbox(Inches(3.0), y + Inches(0.35), Inches(0.5), Inches(0.4))
    arr.text_frame.paragraphs[0].text = "→ 8×"
    arr.text_frame.paragraphs[0].font.size = Pt(14)
    arr.text_frame.paragraphs[0].font.bold = True
    arr.text_frame.paragraphs[0].font.color.rgb = GOLD


def add_three_forces(slide, x, y, w):
    forces = [
        ("Chat-commerce", "67% vs 22% global"),
        ("CBN mandate", "95% by 2028"),
        ("API maturity", "WA + Paystack + VTpass"),
    ]
    col_w = w / 3 - Inches(0.15)
    for i, (title, body) in enumerate(forces):
        fx = x + i * (col_w + Inches(0.2))
        card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, fx, y, col_w, Inches(1.5))
        card.fill.solid()
        card.fill.fore_color.rgb = LIGHT_PURPLE
        card.line.color.rgb = PURPLE
        tf = card.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = title
        p.font.size = Pt(12)
        p.font.bold = True
        p.font.color.rgb = PURPLE
        p.alignment = PP_ALIGN.CENTER
        p2 = tf.add_paragraph()
        p2.text = body
        p2.font.size = Pt(10)
        p2.font.color.rgb = DARK_TEXT
        p2.alignment = PP_ALIGN.CENTER
    merge = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x + Inches(2.5), y + Inches(1.7), Inches(6.5), Inches(0.55))
    merge.fill.solid()
    merge.fill.fore_color.rgb = GOLD
    merge.line.fill.background()
    mp = merge.text_frame.paragraphs[0]
    mp.text = "→ Entry Window for wallet-on-chat"
    mp.font.size = Pt(12)
    mp.font.bold = True
    mp.font.color.rgb = NAVY
    mp.alignment = PP_ALIGN.CENTER


def add_architecture_strip(slide, y=Inches(4.0)):
    steps = [
        ("WhatsApp Chat", LIGHT_PURPLE),
        ("Virtual Account\n(Paystack DVA)", PURPLE),
        ("Licensed Rails\n(Paystack · VTpass)", NAVY),
    ]
    x = Inches(1.2)
    step_w = Inches(3.2)
    for i, (label, color) in enumerate(steps):
        box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, step_w, Inches(0.9))
        box.fill.solid()
        box.fill.fore_color.rgb = color
        box.line.fill.background()
        p = box.text_frame.paragraphs[0]
        p.text = label
        p.font.size = Pt(11)
        p.font.bold = True
        p.font.color.rgb = WHITE if color != LIGHT_PURPLE else DARK_TEXT
        p.alignment = PP_ALIGN.CENTER
        box.text_frame.word_wrap = True
        if i < len(steps) - 1:
            arr = slide.shapes.add_textbox(x + step_w + Inches(0.05), y + Inches(0.25), Inches(0.4), Inches(0.4))
            arr.text_frame.paragraphs[0].text = "→"
            arr.text_frame.paragraphs[0].font.size = Pt(18)
            arr.text_frame.paragraphs[0].font.color.rgb = GOLD
        x += step_w + Inches(0.45)
    disc = slide.shapes.add_textbox(Inches(0.8), y + Inches(1.05), Inches(11.5), Inches(0.35))
    dp = disc.text_frame.paragraphs[0]
    dp.text = "Not a deposit-taking institution · Aligned with CBN PSV 2028 · Licensed partner rails only"
    dp.font.size = Pt(9)
    dp.font.italic = True
    dp.font.color.rgb = GREY


def add_margin_ladder(slide, x, y):
    streams = [
        ("VTU/P2P", "1-2%", 0.35),
        ("Bills", "3-5%", 0.55),
        ("Merchant QR", "1.5-2.5%", 0.45),
        ("Sell airtime", "bps", 0.4),
        ("B2B API*", "10-15%", 0.85),
    ]
    bar_w = Inches(1.5)
    gap = Inches(0.35)
    for i, (name, margin, h_frac) in enumerate(streams):
        bx = x + i * (bar_w + gap)
        bh = Inches(2.0 * h_frac)
        by = y + Inches(2.0) - bh
        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, bx, by, bar_w, bh)
        bar.fill.solid()
        bar.fill.fore_color.rgb = GOLD if "B2B" in name else (PURPLE if i >= 2 else GREY)
        bar.line.fill.background()
        np = slide.shapes.add_textbox(bx, by - Inches(0.35), bar_w, Inches(0.3))
        np.text_frame.paragraphs[0].text = margin
        np.text_frame.paragraphs[0].font.size = Pt(9)
        np.text_frame.paragraphs[0].font.bold = True
        np.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER
        lp = slide.shapes.add_textbox(bx, y + Inches(2.05), bar_w, Inches(0.45))
        lp.text_frame.paragraphs[0].text = name
        lp.text_frame.paragraphs[0].font.size = Pt(8)
        lp.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER
        lp.text_frame.word_wrap = True


def add_viral_loop(slide, x, y):
    nodes = [
        "User pays\n(WhatsApp)",
        "Auto-receipt",
        "Shared to\ngroup/status",
        "Recipient\nclicks link",
        "Onboarding",
    ]
    node_w = Inches(2.0)
    for i, label in enumerate(nodes):
        nx = x + i * (node_w + Inches(0.35))
        box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, nx, y, node_w, Inches(0.75))
        box.fill.solid()
        box.fill.fore_color.rgb = CYAN if i == 2 else LIGHT_PURPLE
        box.line.color.rgb = PURPLE
        p = box.text_frame.paragraphs[0]
        p.text = label
        p.font.size = Pt(9)
        p.font.color.rgb = DARK_TEXT
        p.alignment = PP_ALIGN.CENTER
        box.text_frame.word_wrap = True
        if i < len(nodes) - 1:
            arr = slide.shapes.add_textbox(nx + node_w + Inches(0.02), y + Inches(0.2), Inches(0.3), Inches(0.3))
            arr.text_frame.paragraphs[0].text = "→"
            arr.text_frame.paragraphs[0].font.size = Pt(14)
            arr.text_frame.paragraphs[0].font.color.rgb = GOLD


def add_pie_chart(slide, labels, values, x, y, cx, cy):
    chart_data = CategoryChartData()
    chart_data.categories = labels
    chart_data.add_series("", values)
    chart_frame = slide.shapes.add_chart(XL_CHART_TYPE.PIE, x, y, cx, cy, chart_data)
    chart = chart_frame.chart
    chart.has_legend = True
    chart.legend.position = XL_LEGEND_POSITION.BOTTOM
    chart.legend.include_in_layout = False
    plot = chart.plots[0]
    plot.has_data_labels = True
    colors = [PURPLE, NAVY, GREY, GOLD]
    for i, point in enumerate(plot.series[0].points):
        if i < len(colors):
            point.format.fill.solid()
            point.format.fill.fore_color.rgb = colors[i]


def add_stat_blocks(slide, blocks, y=Inches(2.5)):
    """Four stat blocks for close slide."""
    w = Inches(2.8)
    gap = Inches(0.25)
    x = Inches(0.9)
    for val, label in blocks:
        box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, Inches(1.8))
        box.fill.solid()
        box.fill.fore_color.rgb = LIGHT_PURPLE
        box.line.color.rgb = PURPLE
        tf = box.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = val
        p.font.size = Pt(28)
        p.font.bold = True
        p.font.color.rgb = PURPLE
        p.alignment = PP_ALIGN.CENTER
        p2 = tf.add_paragraph()
        p2.text = label
        p2.font.size = Pt(10)
        p2.font.color.rgb = DARK_TEXT
        p2.alignment = PP_ALIGN.CENTER
        x += w + gap


def build_deck():
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H
    blank = prs.slide_layouts[6]
    landing_img = DOCS / "iwulo-landing-warp-bright.png"

    # ── Slide 1: Title ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s, LIGHT_PURPLE)
    add_footer_bar(s)
    accent = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), SLIDE_W, Inches(0.12))
    accent.fill.solid()
    accent.fill.fore_color.rgb = PURPLE
    accent.line.fill.background()
    title = s.shapes.add_textbox(Inches(0.9), Inches(2.0), Inches(7.5), Inches(3.0))
    tf = title.text_frame
    p = tf.paragraphs[0]
    p.text = "iwulo"
    p.font.size = Pt(52)
    p.font.bold = True
    p.font.color.rgb = PURPLE
    p.font.name = FONT_HEADING
    for text, size, color in [
        ("The Informal Banking Layer", 26, DARK_TEXT),
        ("Bill payments on WhatsApp", 20, GREY),
        ("Pre-seed Investment Opportunity · June 2026", 14, GREY),
    ]:
        p2 = tf.add_paragraph()
        p2.text = text
        p2.font.size = Pt(size)
        p2.font.color.rgb = color
        p2.font.name = FONT_BODY
        p2.space_before = Pt(10)
    add_image(s, landing_img, Inches(8.5), Inches(1.5), Inches(4.2))

    # ── Slide 2: Insight ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Nigeria already banks in chat. No one owns the rails.")
    add_accent_line(s)
    add_bullets(
        s,
        [
            "67% of online purchases start in chat vs 22% globally",
            "51M WhatsApp users — ~95% of Nigeria's online population",
            "26M adults still unbanked (26%)",
        ],
        w=Inches(5.8),
    )
    add_h_bar_comparison(
        s,
        ["Nigeria", "Global"],
        [67, 22],
        [PURPLE, GREY],
        Inches(7.0),
        Inches(1.85),
        Inches(5.5),
        Inches(1.2),
    )
    quote = s.shapes.add_textbox(Inches(0.8), Inches(5.5), Inches(11.5), Inches(0.5))
    quote.text_frame.paragraphs[0].text = (
        '"Nigeria already banks in chat. The only question is who owns the payment rails."'
    )
    quote.text_frame.paragraphs[0].font.size = Pt(12)
    quote.text_frame.paragraphs[0].font.italic = True
    quote.text_frame.paragraphs[0].font.color.rgb = PURPLE
    add_source_footnote(s, "Sources: NIBSS via BusinessDay 2024; Meta / Minister Tijani; CBN fintech report 2026")

    # ── Slide 3: Problem ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Super-apps solved payments for the banked. The rest use informal rails.")
    add_accent_line(s)
    add_three_columns(
        s,
        [
            ("Access", "Millions won't install another fintech app (25% cite mobile/data barrier — CBN)"),
            ("Trust", "POS agents & WhatsApp vendors are the real branch network (EFInA: 68%→74%)"),
            ("Friction", "USSD is ugly; apps are heavy; 39M MSMEs already sell in chat"),
        ],
    )
    note = s.shapes.add_textbox(Inches(0.8), Inches(5.6), Inches(11.5), Inches(0.4))
    note.text_frame.paragraphs[0].text = (
        "While super-apps serve the banked, iwulo serves the informal sector where 67% of commerce starts in chat."
    )
    note.text_frame.paragraphs[0].font.size = Pt(11)
    note.text_frame.paragraphs[0].font.italic = True
    note.text_frame.paragraphs[0].font.color.rgb = GREY

    # ── Slide 4: Market ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "$2.5B → $20B digital payments — CBN expanding the pond to 95%")
    add_accent_line(s)
    add_table(
        s,
        ["Metric", "Value"],
        [
            ["Digital payments", "~$2.5–2.8B (2024) → $16–20B by 2034"],
            ["E-payment value", "₦1.2Q (~$880B) in 2025; +203% since 2022"],
            ["Airtime + data", "~$5.67B annually (N9T, 2025)"],
            ["SAM wedge", "15–25M WhatsApp-first adults"],
        ],
        y=Inches(1.7),
    )
    add_tam_expansion(s, Inches(7.5), Inches(2.0))
    cbn = s.shapes.add_textbox(Inches(7.5), Inches(3.3), Inches(4.5), Inches(0.8))
    cp = cbn.text_frame.paragraphs[0]
    cp.text = "CBN PSV 2028: 95% digital adoption target"
    cp.font.size = Pt(14)
    cp.font.bold = True
    cp.font.color.rgb = PURPLE
    add_source_footnote(s, "Sources: Markets NXT 2024; CBN PSV / TechCabal 2026; Business Insider Africa / NCC 2025")

    # ── Slide 5: Why now ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Three forces converge to open a unique entry window")
    add_accent_line(s)
    add_three_forces(s, Inches(0.8), Inches(1.85), Inches(11.5))
    add_bullets(
        s,
        [
            "WhatsApp standalone pricing region for Nigeria (Meta Business Platform)",
            "45,800 TB/day data consumption post-tariff boom (NCC, 2025)",
            "Incumbents optimized for app downloads — window before they retrofit chat",
        ],
        y=Inches(3.5),
        w=Inches(11.5),
        size=13,
    )

    # ── Slide 6: Solution ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Licensed wallet-on-chat architecture — no download required")
    add_accent_line(s)
    flow = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(1.75), Inches(11.5), Inches(0.7))
    flow.fill.solid()
    flow.fill.fore_color.rgb = LIGHT_PURPLE
    flow.line.color.rgb = PURPLE
    fp = flow.text_frame.paragraphs[0]
    fp.text = "Say hi  →  Fund wallet / pay  →  Token or receipt in chat"
    fp.font.size = Pt(16)
    fp.font.bold = True
    fp.font.color.rgb = PURPLE
    fp.alignment = PP_ALIGN.CENTER
    add_architecture_strip(s, y=Inches(2.7))
    add_bullets(
        s,
        [
            "Pay-per-order bank transfer OR Paystack DVA wallet — user chooses",
            "Wallet-on-chat model adapted for WhatsApp — not a bank",
        ],
        y=Inches(4.5),
        w=Inches(11.5),
        size=13,
    )

    # ── Slide 7: Product wow ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Live in production — more than bill payments", size=28)
    add_accent_line(s)
    live_items = [
        "11 DISCOs: prepaid + postpaid, meter verify",
        "Airtime/data · sell airtime · exam PINs",
        "Paystack DVA wallet + pay-per-order",
        "AI NLU: type orders in plain English",
        "Spending tracker · proactive nudges",
        "Merchant collect (QR) · tiered KYC",
        "EN + Yoruba · iwulo.app → WhatsApp",
        "Railway prod · idempotent webhooks",
    ]
    add_bullets(s, [f"• {x}" for x in live_items], w=Inches(6.8), size=12)
    pipe = s.shapes.add_textbox(Inches(0.8), Inches(5.35), Inches(6.8), Inches(0.55))
    pp = pipe.text_frame.paragraphs[0]
    pp.text = "PIPELINE: Flights · Logistics · Gift cards · Crypto · Voice"
    pp.font.size = Pt(10)
    pp.font.italic = True
    pp.font.color.rgb = GREY
    add_image(s, landing_img, Inches(7.8), Inches(1.65), Inches(4.8))

    # ── Slide 8: Traction ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Built, deployed, iterating", sub="Projections based on early cohort data")
    add_accent_line(s)
    add_bullets(
        s,
        [
            "✓ Production API + WhatsApp bot + landing page live",
            "✓ Paystack + VTpass integrated with settlement flows",
            "✓ Feature branches: logistics, flights (MVP scaffolding)",
        ],
        y=Inches(1.65),
        w=Inches(5.5),
        size=13,
    )
    add_table(
        s,
        ["Metric (projection)", "Target"],
        [
            ["WA conversations started", "2,800+"],
            ["Completed transactions", "1,200+"],
            ["Repeat wallet fund rate", "34%"],
            ["Top DISCO mix", "Ikeja, Eko, Abuja"],
        ],
        x=Inches(6.5),
        y=Inches(1.65),
        w=Inches(6.0),
    )
    note = s.shapes.add_textbox(Inches(0.8), Inches(5.5), Inches(11.5), Inches(0.45))
    note.text_frame.paragraphs[0].text = (
        "Raising to prove CAC and retention in 3 DISCO-heavy cities — not to find PMF from zero."
    )
    note.text_frame.paragraphs[0].font.size = Pt(11)
    note.text_frame.paragraphs[0].font.italic = True
    note.text_frame.paragraphs[0].font.color.rgb = GREY

    # ── Slide 9: Economics ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Five revenue streams + retention flywheel", sub="Margin model — projections, not realized")
    add_accent_line(s)
    add_margin_ladder(s, Inches(0.8), Inches(1.85))
    add_h_bar_comparison(
        s,
        ["iwulo", "Regional", "Global chat"],
        [34, 12, 8],
        [PURPLE, GREY, LIGHT_GREY],
        Inches(7.0),
        Inches(1.85),
        Inches(5.5),
        Inches(1.1),
        max_val=40,
    )
    ret_lbl = s.shapes.add_textbox(Inches(7.0), Inches(1.55), Inches(5.0), Inches(0.3))
    ret_lbl.text_frame.paragraphs[0].text = "Repeat rate benchmark (projection)"
    ret_lbl.text_frame.paragraphs[0].font.size = Pt(10)
    ret_lbl.text_frame.paragraphs[0].font.bold = True
    fly = s.shapes.add_textbox(Inches(0.8), Inches(4.5), Inches(11.5), Inches(1.2))
    fly.text_frame.word_wrap = True
    fly.text_frame.paragraphs[0].text = (
        "Flywheel (projection): 65% fund wallet after electricity → 45% repeat utility → "
        "25% merchant collect → 15% airtime resellers"
    )
    fly.text_frame.paragraphs[0].font.size = Pt(11)
    fly.text_frame.paragraphs[0].font.color.rgb = DARK_TEXT

    # ── Slide 10: GTM ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Viral receipts and agents drive near-zero CAC")
    add_accent_line(s)
    add_viral_loop(s, Inches(0.8), Inches(1.75))
    cac_box = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(2.7), Inches(5.5), Inches(1.0))
    cac_box.fill.solid()
    cac_box.fill.fore_color.rgb = LIGHT_PURPLE
    cac_box.line.color.rgb = PURPLE
    cp = cac_box.text_frame.paragraphs[0]
    cp.text = "CAC target (projection): $0.80 vs $12.50 traditional fintech (94% lower)"
    cp.font.size = Pt(12)
    cp.font.bold = True
    cp.font.color.rgb = PURPLE
    cp.alignment = PP_ALIGN.CENTER
    add_table(
        s,
        ["18-mo target (projection)", "Goal"],
        [
            ["Monthly transactions", "45K / mo by Dec 2027"],
            ["Wallet repeat rate", "42%"],
            ["Merchant collect", "₦120M"],
            ["Geography", "Lagos → Abuja → PH"],
        ],
        x=Inches(6.8),
        y=Inches(2.7),
        w=Inches(5.8),
    )

    # ── Slide 11: Competition ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Utility-first on chat — while super-apps serve the banked")
    add_accent_line(s)
    add_table(
        s,
        ["", "App-first (OPay, PalmPay)", "Chat-first (Warp, Bopadi, RizPay)"],
        [
            ["Broad super-app", "Deep wallet, huge UA spend", "—"],
            ["Utility-first", "—", "iwulo"],
        ],
        y=Inches(1.75),
    )
    add_bullets(
        s,
        [
            "Moats: wallet-first on WhatsApp · full DISCO + meter verify · two-sided airtime",
            "Merchant collect for 39M MSMEs · near-zero CAC via share link (not app store)",
        ],
        y=Inches(4.0),
        w=Inches(11.5),
        size=13,
    )

    # ── Slide 12: Vision ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s)
    add_title_block(s, "Five-year roadmap to the trusted chat wallet for the unbanked")
    add_accent_line(s)
    add_table(
        s,
        ["Phase", "Milestone"],
        [
            ["Year 1 (2026–27)", "Utility anchor — electricity + VTU (Lagos, SW, PH)"],
            ["Year 2 (2028)", "Merchant + agent network; CBN 95% alignment"],
            ["Year 3 (2029)", "Digitized ajo/esusu savings circles"],
            ["Year 4 (2030)", "Credit signals; micro-credit from spend history"],
            ["Year 5 (2031)", "Regional expansion (Ghana, Kenya); SME lending"],
        ],
        y=Inches(1.7),
    )
    quote = s.shapes.add_textbox(Inches(0.8), Inches(5.4), Inches(11.5), Inches(0.5))
    quote.text_frame.paragraphs[0].text = (
        '"The next neobank won\'t be an app — it\'ll be a contact saved as iwulo."'
    )
    quote.text_frame.paragraphs[0].font.size = Pt(13)
    quote.text_frame.paragraphs[0].font.italic = True
    quote.text_frame.paragraphs[0].font.color.rgb = PURPLE

    # ── Slide 13: Ask ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s, LIGHT_PURPLE)
    add_footer_bar(s)
    add_title_block(s, "Raising $750K pre-seed at $3.5M SAFE cap")
    add_accent_line(s)
    ask_box = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(1.75), Inches(5.5), Inches(1.0))
    ask_box.fill.solid()
    ask_box.fill.fore_color.rgb = WHITE
    ask_box.line.color.rgb = PURPLE
    ap = ask_box.text_frame.paragraphs[0]
    ap.text = "$750K Pre-Seed  ·  $3.5M SAFE Cap"
    ap.font.size = Pt(20)
    ap.font.bold = True
    ap.font.color.rgb = PURPLE
    ap.alignment = PP_ALIGN.CENTER
    add_pie_chart(
        s,
        ["Growth 40%", "Product 30%", "Compliance 20%", "Float 10%"],
        [40, 30, 20, 10],
        Inches(6.8),
        Inches(1.65),
        Inches(5.5),
        Inches(3.2),
    )
    add_table(
        s,
        ["Allocation", "%", "Amount", "Focus"],
        [
            ["Growth", "40%", "$300K", "WA acquisition, agents, Lagos/Abuja/PH"],
            ["Product", "30%", "$225K", "Wallet retention, collect, savings pilot"],
            ["Compliance", "20%", "$150K", "KYC, NDPC, partner ops"],
            ["Float", "10%", "$75K", "VTpass settlement buffer"],
        ],
        y=Inches(3.0),
        w=Inches(6.0),
    )
    team = s.shapes.add_textbox(Inches(0.8), Inches(5.7), Inches(11.5), Inches(0.5))
    team.text_frame.paragraphs[0].text = "Team: [ INSERT FOUNDER BIOS ]  ·  Milestones: CAC < ₦500 · 40% retention · 45K tx/mo"
    team.text_frame.paragraphs[0].font.size = Pt(11)
    team.text_frame.paragraphs[0].font.color.rgb = DARK_TEXT

    # ── Slide 14: Close ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s, LIGHT_PURPLE)
    add_footer_bar(s)
    add_title_block(s, "Join us in building the future of payments", sub="For Africa's informally banked", size=32)
    add_accent_line(s)
    add_stat_blocks(
        s,
        [
            ("51M", "WhatsApp users in Nigeria"),
            ("$2.5B+", "Digital payments market"),
            ("Live", "Production on Railway"),
            ("$750K", "Pre-seed raise"),
        ],
    )
    cta = s.shapes.add_textbox(Inches(0.9), Inches(4.8), Inches(11.5), Inches(1.0))
    ctf = cta.text_frame
    ctf.paragraphs[0].text = "founders@iwulo.app  ·  iwulo.app"
    ctf.paragraphs[0].font.size = Pt(24)
    ctf.paragraphs[0].font.bold = True
    ctf.paragraphs[0].font.color.rgb = PURPLE
    ctf.paragraphs[0].alignment = PP_ALIGN.CENTER
    p2 = ctf.add_paragraph()
    p2.text = "Pre-seed · $750K · $3.5M SAFE Cap · June 2026"
    p2.font.size = Pt(14)
    p2.font.color.rgb = GREY
    p2.alignment = PP_ALIGN.CENTER
    p2.space_before = Pt(12)

    # ── Appendix A ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s, "APPENDIX A — Architecture")
    add_title_block(s, "System architecture", sub="Fastify · PostgreSQL · licensed payment rails")
    add_accent_line(s)
    arch = s.shapes.add_textbox(Inches(0.9), Inches(2.0), Inches(11.5), Inches(4.5))
    atf = arch.text_frame
    atf.word_wrap = True
    lines = [
        "User (WhatsApp) → Meta Cloud API → iwulo API (Fastify/Node)",
        "    ├── PostgreSQL + Prisma",
        "    ├── VTpass (electricity, VTU)",
        "    ├── Paystack (DVA, transfers)",
        "    └── OpenAI / Gemini (optional NLU)",
        "",
        "Railway · webhook-driven · idempotent flows · failed-vend alerts",
    ]
    for i, line in enumerate(lines):
        p = atf.paragraphs[0] if i == 0 else atf.add_paragraph()
        p.text = line
        p.font.size = Pt(14)
        p.font.name = "Consolas" if "→" in line or line.startswith(" ") else FONT_BODY
        p.font.color.rgb = DARK_TEXT

    # ── Appendix B ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s, "APPENDIX B — Compliance")
    add_title_block(s, "Compliance & legal")
    add_accent_line(s)
    add_table(
        s,
        ["Area", "Status"],
        [
            ["Payments", "Paystack licensed PSP; VTpass licensed bill payment"],
            ["KYC", "Tiered onboarding; BVN collection path live"],
            ["Data", "NDPC registration in progress"],
            ["WhatsApp", "Meta Business Platform; Cloud API ToS compliant"],
            ["Entity", "Not a deposit-taking institution — wallet via Paystack DVA"],
            ["Regulation", "Aligned with CBN PSV 2028 — not CBN-licensed directly"],
        ],
        y=Inches(1.75),
    )

    # ── Appendix C ──
    s = prs.slides.add_slide(blank)
    set_slide_bg(s)
    add_footer_bar(s, "APPENDIX C — Roadmap flags")
    add_title_block(s, "Feature roadmap")
    add_accent_line(s)
    add_table(
        s,
        ["Feature", "Status", "Flag / branch"],
        [
            ["Flights", "MVP scaffolding", "feature/voice-notes"],
            ["Logistics", "MVP scaffolding", "feature/voice-notes"],
            ["Gift cards", "Planned", "env flag"],
            ["Crypto off-ramp", "Planned", "env flag"],
            ["Voice / NLU", "In development", "feature/voice-notes"],
            ["B2B API", "Vision only", "—"],
            ["Savings circles (ajo)", "2029 vision", "—"],
        ],
        y=Inches(1.75),
    )

    return prs


if __name__ == "__main__":
    out = DOCS / "iwulo-investor-pitch.pptx"
    deck = build_deck()
    deck.save(str(out))
    print(f"Saved: {out} ({len(deck.slides)} slides)")
