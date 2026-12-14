#!/usr/bin/env python3
"""Parse KonBriefing cyber-attacks HTML into structured JSON for MapaCyberseguridad.

Usage:
  python3 scripts/parse_konbriefing.py --input /tmp/konbriefing.html --land /tmp/land-110m.json
  python3 scripts/parse_konbriefing.py --fetch --land /tmp/land-110m.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import urllib.request
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup

KONBRIEFING_URL = "https://konbriefing.com/en-topics/cyber-attacks"

MONTH_MAP = {
    "january": "01", "february": "02", "march": "03", "april": "04",
    "may": "05", "june": "06", "july": "07", "august": "08",
    "september": "09", "october": "10", "november": "11", "december": "12",
}

# (lon, lat, spread_lon, spread_lat)
COUNTRY_COORDS: dict[str, tuple[float, float, float, float]] = {
    "USA": (-98.5, 39.5, 16.0, 6.5),
    "Germany": (10.4, 51.1, 3.2, 2.4),
    "Japan": (138.2, 36.2, 2.8, 3.2),
    "France": (2.2, 46.6, 3.4, 2.6),
    "Brazil": (-51.9, -14.2, 9.0, 7.5),
    "Switzerland": (8.2, 46.8, 1.4, 0.8),
    "UK": (-2.2, 54.0, 2.4, 2.6),
    "Australia": (134.5, -25.7, 11.0, 6.5),
    "Canada": (-106.3, 56.1, 16.0, 5.5),
    "Argentina": (-64.2, -32.2, 3.8, 6.2),
    "South Korea": (127.8, 36.5, 1.3, 1.4),
    "Belgium": (4.5, 50.8, 1.1, 0.7),
    "Italy": (12.6, 42.8, 2.6, 3.2),
    "Austria": (14.5, 47.5, 2.0, 0.9),
    "Netherlands": (5.3, 52.1, 1.1, 0.9),
    "Denmark": (9.5, 56.2, 1.3, 0.9),
    "Portugal": (-8.2, 39.5, 1.0, 1.9),
    "Spain": (-3.7, 40.4, 3.4, 2.2),
    "India": (78.9, 20.6, 5.5, 6.5),
    "Sweden": (16.5, 61.0, 2.8, 4.2),
    "Singapore": (103.82, 1.35, 0.25, 0.25),
    "China": (104.2, 35.8, 11.0, 6.5),
    "Taiwan": (121.0, 23.7, 0.7, 1.1),
    "Philippines": (121.8, 12.9, 1.8, 2.8),
    "Poland": (19.1, 51.9, 2.8, 1.6),
    "Norway": (8.5, 61.5, 2.8, 4.2),
    "South Africa": (24.0, -29.0, 4.2, 3.2),
    "Ireland": (-8.2, 53.4, 1.3, 1.1),
    "Czech Republic": (15.5, 49.8, 1.6, 0.8),
    "Colombia": (-74.1, 4.6, 2.8, 2.8),
    "Iceland": (-19.0, 64.9, 2.2, 0.9),
    "New Zealand": (172.5, -41.5, 2.2, 3.2),
    "Romania": (25.0, 45.9, 2.2, 1.3),
    "Thailand": (100.9, 15.8, 2.0, 2.8),
    "Chile": (-71.5, -33.5, 1.3, 6.5),
    "Russia": (60.0, 58.0, 22.0, 5.5),
    "Mexico": (-102.5, 23.6, 5.5, 3.8),
    "Greece": (21.8, 39.1, 2.0, 1.6),
    "Ukraine": (31.2, 48.4, 3.8, 2.0),
    "Hong Kong": (114.17, 22.32, 0.25, 0.25),
    "Latvia": (24.6, 56.9, 1.3, 0.7),
    "Finland": (25.7, 62.9, 2.2, 3.2),
    "Croatia": (15.2, 45.1, 1.3, 0.9),
    "Lithuania": (23.9, 55.2, 1.3, 0.7),
    "Luxembourg": (6.13, 49.81, 0.35, 0.35),
    "Slovenia": (14.8, 46.1, 0.9, 0.6),
    "Uruguay": (-56.0, -33.0, 1.1, 1.1),
    "Peru": (-75.0, -9.2, 2.2, 3.2),
    "Israel": (34.8, 31.5, 0.5, 0.9),
    "UAE": (54.3, 24.4, 1.2, 0.7),
    "United Arab Emirates": (54.3, 24.4, 1.2, 0.7),
    "Saudi Arabia": (45.0, 24.0, 4.2, 3.2),
    "Turkey": (35.2, 39.0, 4.2, 1.6),
    "Indonesia": (113.9, -2.5, 5.5, 2.2),
    "Malaysia": (101.9, 4.2, 1.6, 1.1),
    "Vietnam": (106.5, 16.0, 1.3, 3.2),
    "Nigeria": (8.6, 9.0, 2.8, 2.2),
    "Kenya": (37.9, -0.5, 1.6, 1.6),
    "Egypt": (30.8, 26.8, 2.8, 2.8),
    "Morocco": (-7.1, 31.8, 2.2, 1.6),
    "Bolivia": (-64.5, -16.5, 2.2, 2.2),
    "Ecuador": (-78.5, -1.8, 1.3, 1.3),
    "Costa Rica": (-84.0, 9.9, 0.7, 0.7),
    "Hungary": (19.5, 47.2, 1.5, 0.9),
    "Slovakia": (19.7, 48.7, 1.5, 0.7),
    "Bulgaria": (25.5, 42.7, 1.8, 0.9),
    "Estonia": (25.0, 58.6, 1.2, 0.7),
    "Serbia": (21.0, 44.0, 1.5, 1.1),
    "Malta": (14.4, 35.9, 0.2, 0.2),
    "Cyprus": (33.4, 35.1, 0.5, 0.3),
    "Pakistan": (69.3, 30.4, 3.5, 3.2),
    "Bangladesh": (90.4, 23.7, 1.5, 1.5),
    "Sri Lanka": (80.7, 7.9, 0.8, 1.2),
    "Nepal": (84.1, 28.4, 1.8, 0.8),
    "Iran": (53.7, 32.4, 4.5, 3.5),
    "Iraq": (43.7, 33.2, 2.5, 2.2),
    "Jordan": (36.2, 31.2, 1.2, 1.2),
    "Qatar": (51.2, 25.3, 0.4, 0.4),
    "Kuwait": (47.5, 29.3, 0.5, 0.5),
    "Oman": (56.0, 21.5, 2.2, 2.2),
    "Ghana": (-1.0, 7.9, 1.5, 1.8),
    "Tunisia": (9.5, 33.9, 1.5, 1.8),
    "Algeria": (1.7, 28.0, 4.5, 3.5),
    "Guatemala": (-90.2, 15.8, 1.0, 1.0),
    "Panama": (-80.8, 8.5, 1.2, 0.6),
    "Dominican Republic": (-70.2, 18.7, 1.0, 0.6),
    "Puerto Rico": (-66.5, 18.2, 0.5, 0.3),
    "Paraguay": (-58.4, -23.4, 2.0, 2.0),
    "Venezuela": (-66.6, 6.4, 3.0, 2.5),
    "El Salvador": (-88.9, 13.8, 0.5, 0.4),
    "Moldova": (28.4, 47.4, 0.8, 1.0),
    "Georgia": (43.4, 42.3, 1.2, 0.7),
    "Armenia": (45.0, 40.1, 0.8, 0.7),
    "Kazakhstan": (66.9, 48.0, 8.0, 3.5),
    "Uzbekistan": (64.6, 41.4, 3.5, 2.0),
    "Mongolia": (103.8, 46.9, 5.0, 2.2),
    "Cambodia": (104.9, 12.6, 1.5, 1.3),
    "Myanmar": (96.0, 21.9, 2.2, 3.5),
    "Namibia": (18.5, -22.9, 3.0, 3.0),
    "Botswana": (24.7, -22.3, 2.5, 2.0),
    "Zimbabwe": (29.2, -19.0, 2.0, 1.8),
    "Tanzania": (34.9, -6.4, 2.8, 2.8),
    "Uganda": (32.3, 1.4, 1.5, 1.5),
    "Ethiopia": (40.5, 9.1, 3.5, 2.8),
    "Senegal": (-14.5, 14.5, 1.5, 1.2),
    "Ivory Coast": (-5.5, 7.5, 1.5, 1.5),
    "Liechtenstein": (9.55, 47.16, 0.1, 0.1),
    "Monaco": (7.42, 43.73, 0.08, 0.08),
    "Andorra": (1.52, 42.5, 0.1, 0.1),
    "North Macedonia": (21.7, 41.6, 0.8, 0.6),
    "Albania": (20.2, 41.2, 0.7, 1.1),
    "Bosnia and Herzegovina": (17.7, 43.9, 1.2, 0.9),
    "Montenegro": (19.3, 42.7, 0.6, 0.6),
    "Kosovo": (20.9, 42.6, 0.5, 0.5),
    "Belarus": (27.9, 53.7, 2.5, 1.5),
    "Azerbaijan": (47.6, 40.1, 1.5, 1.0),
    "Lebanon": (35.9, 33.9, 0.4, 0.6),
    "Bahrain": (50.55, 26.07, 0.15, 0.15),
    "Fiji": (178.0, -17.7, 1.0, 1.0),
    "Papua New Guinea": (143.9, -6.3, 3.0, 2.0),
    "Global": (0.0, 20.0, 6.0, 4.0),
    "EU": (9.0, 50.0, 4.0, 3.0),
    "Europe": (10.0, 49.0, 5.0, 3.0),
}

# Exact city coordinates for major hubs & featured cases
CITY_HINTS: list[tuple[str, tuple[float, float]]] = [
    ("melbourne", (144.96, -37.81)),
    ("sydney", (151.21, -33.87)),
    ("brisbane", (153.03, -27.47)),
    ("perth", (115.86, -31.95)),
    ("tokyo", (139.69, 35.69)),
    ("osaka", (135.50, 34.69)),
    ("yokohama", (139.64, 35.44)),
    ("nagoya", (136.91, 35.18)),
    ("kyoto", (135.77, 35.01)),
    ("fukuoka", (130.40, 33.59)),
    ("seoul", (126.98, 37.57)),
    ("busan", (129.08, 35.18)),
    ("singapore", (103.82, 1.35)),
    ("hong kong", (114.17, 22.32)),
    ("taipei", (121.57, 25.03)),
    ("paris", (2.35, 48.86)),
    ("lyon", (4.84, 45.76)),
    ("marseille", (5.37, 43.30)),
    ("brest", (-4.49, 48.39)),
    ("arkéa", (-4.49, 48.39)),
    ("london", (-0.13, 51.51)),
    ("manchester", (-2.24, 53.48)),
    ("abingdon", (-1.28, 51.67)),
    ("berlin", (13.40, 52.52)),
    ("munich", (11.58, 48.14)),
    ("münchen", (11.58, 48.14)),
    ("frankfurt", (8.68, 50.11)),
    ("hamburg", (9.99, 53.55)),
    ("cologne", (6.96, 50.94)),
    ("zurich", (8.54, 47.37)),
    ("zürich", (8.54, 47.37)),
    ("geneva", (6.14, 46.20)),
    ("bern", (7.45, 46.95)),
    ("vienna", (16.37, 48.21)),
    ("wien", (16.37, 48.21)),
    ("brussels", (4.35, 50.85)),
    ("bruxelles", (4.35, 50.85)),
    ("antwerp", (4.40, 51.22)),
    ("amsterdam", (4.90, 52.37)),
    ("rotterdam", (4.48, 51.92)),
    ("madrid", (-3.70, 40.42)),
    ("barcelona", (2.17, 41.39)),
    ("lisbon", (-9.14, 38.72)),
    ("rome", (12.50, 41.90)),
    ("milan", (9.19, 45.46)),
    ("stockholm", (18.07, 59.33)),
    ("copenhagen", (12.57, 55.68)),
    ("oslo", (10.75, 59.91)),
    ("helsinki", (24.94, 60.17)),
    ("warsaw", (21.01, 52.23)),
    ("prague", (14.44, 50.08)),
    ("athens", (23.73, 37.98)),
    ("dublin", (-6.26, 53.35)),
    ("new york", (-74.01, 40.71)),
    ("los angeles", (-118.24, 34.05)),
    ("san francisco", (-122.42, 37.77)),
    ("chicago", (-87.63, 41.88)),
    ("houston", (-95.37, 29.76)),
    ("dallas", (-96.80, 32.78)),
    ("atlanta", (-84.39, 33.75)),
    ("birmingham, alabama", (-86.80, 33.52)),
    ("alabama power", (-86.80, 33.52)),
    ("georgia power", (-84.39, 33.75)),
    ("miami", (-80.19, 25.76)),
    ("seattle", (-122.33, 47.61)),
    ("boston", (-71.06, 42.36)),
    ("washington", (-77.04, 38.91)),
    ("toronto", (-79.38, 43.65)),
    ("montreal", (-73.57, 45.50)),
    ("vancouver", (-123.12, 49.28)),
    ("são paulo", (-46.63, -23.55)),
    ("sao paulo", (-46.63, -23.55)),
    ("rio de janeiro", (-43.17, -22.91)),
    ("brasília", (-47.88, -15.79)),
    ("buenos aires", (-58.38, -34.60)),
    ("córdoba", (-64.18, -31.42)),
    ("cordoba", (-64.18, -31.42)),
    ("villa carlos paz", (-64.50, -31.42)),
    ("cosquín", (-64.47, -31.24)),
    ("la falda", (-64.49, -31.09)),
    ("la cumbre", (-64.49, -30.98)),
    ("achiras", (-64.99, -33.17)),
    ("almafuerte", (-64.26, -32.19)),
    ("las varillas", (-62.72, -31.87)),
    ("ushuaia", (-68.30, -54.80)),
    ("puerto deseado", (-65.90, -47.75)),
    ("el chaltén", (-72.89, -49.33)),
    ("goya", (-59.26, -29.14)),
    ("eldorado", (-54.61, -26.40)),
    ("deán funes", (-64.35, -30.42)),
    ("cañada de gómez", (-61.39, -32.82)),
    ("rosario", (-60.65, -32.95)),
    ("santiago", (-70.67, -33.45)),
    ("bogotá", (-74.07, 4.71)),
    ("bogota", (-74.07, 4.71)),
    ("mexico city", (-99.13, 19.43)),
    ("lima", (-77.04, -12.05)),
    ("montevideo", (-56.16, -34.90)),
    ("mumbai", (72.88, 19.08)),
    ("bengaluru", (77.59, 12.97)),
    ("new delhi", (77.21, 28.61)),
    ("johannesburg", (28.05, -26.20)),
    ("cape town", (18.42, -33.92)),
    ("tolmin", (13.73, 46.18)),
    ("ljubljana", (14.51, 46.06)),
    ("auckland", (174.76, -36.85)),
    ("wellington", (174.78, -41.29)),
]

# State / province / regional coordinates for much better geographic spread
REGION_HINTS: list[tuple[str, tuple[float, float, float, float]]] = [
    # USA states
    ("california", (-119.5, 36.7, 3.2, 4.5)),
    ("texas", (-99.3, 31.2, 5.0, 4.0)),
    ("florida", (-81.6, 28.0, 2.2, 3.2)),
    ("new york", (-75.5, 42.9, 3.0, 2.0)),
    ("pennsylvania", (-77.8, 40.9, 2.8, 1.4)),
    ("illinois", (-89.2, 40.1, 1.8, 2.6)),
    ("ohio", (-82.8, 40.4, 2.0, 1.8)),
    ("georgia", (-83.4, 32.7, 2.0, 2.2)),
    ("north carolina", (-79.4, 35.5, 3.2, 1.3)),
    ("michigan", (-84.7, 43.8, 2.2, 2.2)),
    ("new jersey", (-74.6, 40.2, 0.9, 1.3)),
    ("virginia", (-78.7, 37.5, 2.6, 1.4)),
    ("washington", (-120.5, 47.4, 3.0, 1.8)),
    ("arizona", (-111.7, 34.2, 2.6, 2.6)),
    ("massachusetts", (-71.8, 42.3, 1.5, 0.7)),
    ("tennessee", (-86.4, 35.8, 3.4, 1.0)),
    ("indiana", (-86.2, 39.9, 1.5, 2.0)),
    ("missouri", (-92.5, 38.4, 2.6, 2.0)),
    ("maryland", (-76.7, 39.0, 1.5, 0.8)),
    ("wisconsin", (-89.8, 44.6, 2.0, 2.2)),
    ("colorado", (-105.5, 39.0, 3.0, 2.0)),
    ("minnesota", (-94.3, 46.2, 2.6, 2.8)),
    ("south carolina", (-80.9, 33.9, 1.8, 1.4)),
    ("alabama", (-86.8, 32.8, 1.6, 2.2)),
    ("louisiana", (-92.0, 31.0, 2.2, 1.6)),
    ("kentucky", (-85.3, 37.5, 2.8, 1.2)),
    ("oregon", (-120.6, 44.0, 3.0, 2.0)),
    ("oklahoma", (-97.5, 35.5, 3.0, 1.5)),
    ("connecticut", (-72.7, 41.6, 0.9, 0.5)),
    ("utah", (-111.7, 39.3, 2.0, 2.6)),
    ("iowa", (-93.5, 42.0, 2.6, 1.5)),
    ("nevada", (-116.8, 39.3, 2.6, 3.2)),
    ("arkansas", (-92.4, 34.9, 2.0, 1.6)),
    ("mississippi", (-89.7, 32.7, 1.5, 2.2)),
    ("kansas", (-98.4, 38.5, 3.2, 1.5)),
    ("new mexico", (-106.1, 34.4, 2.6, 2.6)),
    ("nebraska", (-99.8, 41.5, 3.4, 1.4)),
    ("idaho", (-114.6, 44.3, 2.0, 3.0)),
    ("west virginia", (-80.6, 38.9, 1.6, 1.4)),
    ("hawaii", (-156.3, 20.8, 1.6, 1.0)),
    ("new hampshire", (-71.6, 43.7, 0.7, 1.2)),
    ("maine", (-69.2, 45.2, 1.6, 2.0)),
    ("montana", (-109.6, 46.9, 4.4, 2.0)),
    ("rhode island", (-71.5, 41.7, 0.3, 0.3)),
    ("delaware", (-75.5, 39.0, 0.4, 0.6)),
    ("south dakota", (-100.2, 44.4, 3.2, 1.5)),
    ("north dakota", (-100.4, 47.4, 3.2, 1.4)),
    ("alaska", (-151.0, 63.5, 6.0, 3.0)),
    ("vermont", (-72.6, 44.0, 0.6, 1.2)),
    ("wyoming", (-107.5, 43.0, 2.8, 1.8)),
    # Germany states
    ("bavaria", (11.5, 48.8, 2.4, 1.6)),
    ("bayern", (11.5, 48.8, 2.4, 1.6)),
    ("baden-württemberg", (9.1, 48.6, 1.8, 1.4)),
    ("north rhine-westphalia", (7.4, 51.4, 1.8, 1.2)),
    ("nordrhein-westfalen", (7.4, 51.4, 1.8, 1.2)),
    ("hesse", (9.0, 50.6, 1.4, 1.4)),
    ("hessen", (9.0, 50.6, 1.4, 1.4)),
    ("lower saxony", (9.7, 52.7, 2.4, 1.4)),
    ("niedersachsen", (9.7, 52.7, 2.4, 1.4)),
    ("saxony", (13.3, 51.0, 1.8, 0.9)),
    ("sachsen", (13.3, 51.0, 1.8, 0.9)),
    ("rhineland-palatinate", (7.4, 49.9, 1.2, 1.1)),
    ("brandenburg", (13.5, 52.4, 1.8, 1.2)),
    ("schleswig-holstein", (9.8, 54.2, 1.4, 0.9)),
    ("thuringia", (11.0, 50.9, 1.3, 0.8)),
    # France regions
    ("île-de-france", (2.4, 48.7, 1.0, 0.7)),
    ("auvergne", (4.5, 45.5, 2.2, 1.4)),
    ("occitanie", (2.2, 43.7, 2.8, 1.4)),
    ("nouvelle-aquitaine", (-0.1, 45.2, 2.2, 2.4)),
    ("bretagne", (-2.8, 48.2, 2.0, 0.9)),
    ("normandie", (0.1, 49.1, 2.0, 0.9)),
    ("grand est", (5.8, 48.7, 2.4, 1.4)),
    ("hauts-de-france", (2.8, 50.2, 1.8, 1.0)),
    ("provence", (5.9, 43.9, 1.8, 1.0)),
    # Japan prefectures
    ("hokkaido", (142.8, 43.4, 3.0, 2.0)),
    ("aichi", (137.1, 35.1, 0.8, 0.7)),
    ("kanagawa", (139.4, 35.4, 0.6, 0.5)),
    ("saitama", (139.5, 36.0, 0.7, 0.5)),
    ("chiba", (140.2, 35.5, 0.7, 0.8)),
    ("hyogo", (134.9, 35.0, 0.8, 0.8)),
    ("shizuoka", (138.3, 35.0, 1.2, 0.6)),
    ("hiroshima", (132.8, 34.6, 1.0, 0.6)),
    ("miyagi", (140.9, 38.4, 0.8, 0.8)),
    # UK / Canada / Australia / Brazil / Argentina
    ("scotland", (-4.2, 56.8, 2.4, 1.8)),
    ("wales", (-3.7, 52.3, 1.2, 1.2)),
    ("ontario", (-80.5, 44.5, 4.5, 2.6)),
    ("quebec", (-72.5, 46.8, 4.0, 2.2)),
    ("british columbia", (-123.5, 50.5, 4.0, 2.6)),
    ("alberta", (-114.5, 52.5, 3.0, 3.0)),
    ("victoria", (144.3, -37.0, 3.0, 1.8)),
    ("new south wales", (148.5, -33.0, 4.0, 2.6)),
    ("queensland", (147.0, -24.0, 4.5, 4.0)),
    ("western australia", (118.0, -29.0, 4.0, 4.0)),
    ("minas gerais", (-44.5, -18.8, 4.0, 3.5)),
    ("paraná", (-51.5, -24.7, 3.0, 2.0)),
    ("rio grande do sul", (-53.0, -29.8, 3.0, 2.4)),
    ("bahia", (-41.7, -12.5, 3.5, 3.5)),
    ("santa catarina", (-50.5, -27.2, 2.4, 1.4)),
    ("santa fe", (-61.0, -31.5, 2.0, 3.0)),
    ("mendoza", (-68.6, -34.2, 1.8, 2.5)),
    ("santa cruz", (-69.5, -48.8, 3.0, 2.5)),
    ("tierra del fuego", (-67.8, -54.4, 1.4, 0.9)),
    ("misiones", (-54.7, -26.8, 1.2, 1.4)),
    ("corrientes", (-57.8, -28.8, 1.8, 1.6)),
    ("tucumán", (-65.3, -27.0, 0.9, 0.9)),
    ("salta", (-64.8, -24.8, 2.4, 1.8)),
    ("chubut", (-68.5, -44.0, 3.0, 2.0)),
    ("neuquén", (-70.0, -38.8, 1.8, 2.0)),
    ("flanders", (4.4, 51.0, 1.4, 0.5)),
    ("wallonia", (4.9, 50.3, 1.5, 0.6)),
    ("catalonia", (1.8, 41.7, 1.4, 1.0)),
    ("andalusia", (-4.8, 37.4, 2.8, 1.2)),
    ("lombardy", (9.8, 45.6, 1.5, 0.9)),
]

SECTOR_RULES: list[tuple[str, str]] = [
    ("Gobierno", r"\b(government|ministry|municipality|municipal|city of|town of|council|authority|parliament|police|court|justice|embassy|customs|tax office|public sector|mayor|city hall|senate|federal|agency|administration|gobierno|ministerio|municipalidad|diputados|prefectural|borough|commune|county of|state agency|public administration|election|voting|defense ministry|military|army|navy|air force)\b"),
    ("Salud", r"\b(hospital|health|clinic|medical|pharma|healthcare|doctor|patient|dental|biotech|care home|nursing|ambulance|blood|oncology|mental health|sanit|clinica|pharmacy|diagnostic|radiology|medtech|laboratory|ivf)\b"),
    ("Finanzas", r"\b(bank|financ|insur|credit union|payment|fintech|crypto|exchange|investment|asset management|broker|securities|wealth|mortgage|pension|mutual|credit|treasury|accounting|audit firm|tax firm|banco)\b"),
    ("Energía / Utilities", r"\b(energy|power|electric|utility|utilities|water|gas|oil|nuclear|atomic|grid|solar|wind|pipeline|fuel|refinery|heating|sewage|waste management|recycling)\b"),
    ("Transporte", r"\b(airline|airport|aviation|rail|train|transit|transport|logistics|shipping|port |maritime|freight|postal|courier|ferry|metro|bus |highway|toll|cargo|delivery|trucking|fleet)\b"),
    ("Tecnología / Telecom", r"\b(software|tech|telecom|isp|hosting|cloud|data center|saas|it provider|it service|cybersecurity|mobile operator|telecommunication|internet provider|platform|managed service|msp|developer|semiconductor|electronics|telecoms)\b"),
    ("Educación", r"\b(university|school|college|academy|education|student|campus|polytechnic|high school|kindergarten|research institute|research authority|universidad|school district)\b"),
    ("Retail / Consumo", r"\b(retail|store|shop|supermarket|grocery|e-commerce|ecommerce|fashion|apparel|eyewear|beauty|food|beverage|restaurant|hotel|hospitality|resort|ski|tourism|travel|mall|bookseller|furnishings|furniture|consumer|bakery|brewery|chain|cinema|ticketing|catering|refrigeration)\b"),
    ("Industria", r"\b(manufactur|industrial|automotive|car maker|aerospace|factory|steel|chemical|machinery|engineering|packaging|construction|mining|metal|defense contractor|shipyard|equipment|plastic|textile|print)\b"),
    ("Medios / Cultura", r"\b(media|news|newspaper|broadcast|tv|radio|publish|museum|library|theater|theatre|gaming|game|sport|football|club|music|entertainment|casino|betting|lottery|festival|opera|zoo|cultural)\b"),
    ("Legal / Servicios", r"\b(law firm|legal|attorney|solicitor|notary|consult|real estate|property|hr |recruit|staffing|marketing|advertising|architecture|chamber of commerce|association|union|ngo|charity|nonprofit|foundation)\b"),
]

VECTOR_RULES: list[tuple[str, str]] = [
    ("Ransomware", r"\b(ransomware|ransom|extort|file-encrypt|encrypt(ed|ing)|lockbit|clop|cl0p|qilin|akira|play|blackcat|inc ransom|safepay|lynx|dragonforce|medusa|rhysida|babuk|sinobi|warlock|bianlian|hunters|killsec|everest|cactus|fog|interlock|black basta)\b"),
    ("Filtración de datos", r"\b(data breach|data leak|data theft|exfiltrat|stolen data|exposed|exposure|leak(ed|ing)?|personal data|customer data|patient data|records|database|compromised data|sensitive data|data stolen|copied customer)\b"),
    ("Acceso no autorizado", r"\b(unauthori[sz]ed|intrusion|compromise[d]?|hack(ed|ing)?|infiltrat|illegal access|account takeover|credential|breach)\b"),
    ("Cadena de suministro", r"\b(vendor|supplier|third[- ]party|service provider|software provider|hosting provider|it provider|ticketing provider|marketing provider|supply chain|managed service|external .*provider|outsourced|shared it)\b"),
    ("DDoS", r"\b(ddos|denial[- ]of[- ]service|dos attack|distributed denial|flood(ed|ing)?|overwhelm)\b"),
    ("Phishing / Fraude", r"\b(phishing|social engineering|fraud\w*|scam\w*|bec|business email|spoof\w*|impersonat\w*|email compromise)\b"),
    ("Malware / Wiper", r"\b(malware|trojan|virus|wiper|spyware|infostealer|backdoor|botnet|rootkit|malicious software|malicious code)\b"),
    ("Defacement", r"\b(deface|defacement|website hack|unauthorized content on the.*website|posted unauthorized content)\b"),
    ("OT / Ciber-físico", r"\b(refrigeration|temperature settings|temperatures rose|temperature|scada|ics|industrial control)\b"),
]


def deterministic_jitter(seed_str: str, spread_lon: float, spread_lat: float) -> tuple[float, float]:
    h = hashlib.sha256(seed_str.encode("utf-8")).digest()
    u1 = int.from_bytes(h[0:4], "big") / 0xFFFFFFFF - 0.5
    u2 = int.from_bytes(h[4:8], "big") / 0xFFFFFFFF - 0.5
    return u1 * spread_lon, u2 * spread_lat


def within_country_bounds(country: str, lon: float, lat: float) -> bool:
    if country not in COUNTRY_COORDS or country in ("Global", "EU", "Europe"):
        return True
    cx, cy, sx, sy = COUNTRY_COORDS[country]
    max_lon = max(sx * 2.5, 18.0)
    max_lat = max(sy * 2.5, 14.0)
    # Allow Alaska/Hawaii for USA
    if country == "USA":
        max_lon, max_lat = 65.0, 32.0
    return abs(lon - cx) <= max_lon and abs(lat - cy) <= max_lat


def geolocate(ev_id: str, country: str, lead: str, title: str) -> tuple[float, float]:
    hay = f"{lead} {title}".lower()
    for city, (clon, clat) in CITY_HINTS:
        if re.search(rf"\b{re.escape(city)}\b", hay) and within_country_bounds(country, clon, clat):
            dlon, dlat = deterministic_jitter(ev_id, 0.55, 0.55)
            return round(clon + dlon, 3), round(clat + dlat, 3)
    for region, (rlon, rlat, rsx, rsy) in REGION_HINTS:
        if re.search(rf"\b{re.escape(region)}\b", hay) and within_country_bounds(country, rlon, rlat):
            dlon, dlat = deterministic_jitter(ev_id, rsx * 0.85, rsy * 0.85)
            return round(max(-179.0, min(179.0, rlon + dlon)), 3), round(max(-58.0, min(74.0, rlat + dlat)), 3)
    cx, cy, sx, sy = COUNTRY_COORDS.get(country, (0.0, 20.0, 6.0, 4.0))
    # Slightly wider spread for large countries without a matched city/region
    dlon, dlat = deterministic_jitter(ev_id, sx * 1.15, sy * 1.15)
    lon = max(-179.0, min(179.0, cx + dlon))
    lat = max(-58.0, min(74.0, cy + dlat))
    return round(lon, 3), round(lat, 3)


def relax_overlaps(incidents: list[dict[str, Any]], min_deg: float = 0.55, iterations: int = 5) -> None:
    """Gently pushes colliding points apart so zoomed-in dense clusters remain individually clickable."""
    n = len(incidents)
    for _ in range(iterations):
        for i in range(n):
            a = incidents[i]
            cos_lat = max(0.25, math.cos(math.radians(a["lat"])))
            for j in range(i + 1, n):
                b = incidents[j]
                dlat = b["lat"] - a["lat"]
                if abs(dlat) >= min_deg:
                    continue
                dlon = (b["lon"] - a["lon"]) * cos_lat
                if abs(dlon) >= min_deg:
                    continue
                dist = math.hypot(dlon, dlat)
                if dist >= min_deg:
                    continue
                if dist < 1e-4:
                    # Deterministic angle fallback for identical coords
                    ang = ((i * 2.399963 + j * 0.618033) % (2 * math.pi))
                    ux, uy = math.cos(ang), math.sin(ang)
                else:
                    ux, uy = dlon / dist, dlat / dist
                push = (min_deg - dist) * 0.38
                a["lon"] = round(max(-179.0, min(179.0, a["lon"] - (ux * push) / cos_lat)), 3)
                a["lat"] = round(max(-58.0, min(74.0, a["lat"] - uy * push)), 3)
                b["lon"] = round(max(-179.0, min(179.0, b["lon"] + (ux * push) / cos_lat)), 3)
                b["lat"] = round(max(-58.0, min(74.0, b["lat"] + uy * push)), 3)


def extract_records(text: str) -> int | None:
    m = re.search(r"(\d+(?:[\.,]\d+)?)\s*(million|billion)\b", text, re.I)
    if m:
        val = float(m.group(1).replace(",", "."))
        mult = 1_000_000_000 if m.group(2).lower() == "billion" else 1_000_000
        # Avoid matching EUR 100 million as records
        prefix = text[max(0, m.start() - 12):m.start()].lower()
        if any(curr in prefix for curr in ("eur", "usd", "gbp", "$", "€", "£", "dollar", "euro")):
            return None
        return int(round(val * mult))
    m2 = re.search(r"\b(\d{1,3}(?:,\d{3})+)\s*(?:people|individuals|customers|records|accounts|patients|users|members|passengers|students|employees|partners)\b", text, re.I)
    if m2:
        return int(m2.group(1).replace(",", ""))
    return None


def extract_financial_eur(text: str) -> int | None:
    m = re.search(r"(?:eur|€)\s*(\d+(?:[\.,]\d+)?)\s*(million|billion)?\b", text, re.I)
    if m:
        val = float(m.group(1).replace(",", "."))
        unit = (m.group(2) or "").lower()
        if unit == "billion":
            return int(val * 1_000_000_000)
        if unit == "million":
            return int(val * 1_000_000)
        return int(val)
    return None


def parse_month_iso(label: str) -> str:
    parts = label.strip().lower().split()
    if len(parts) == 2 and parts[0] in MONTH_MAP:
        return f"{parts[1]}-{MONTH_MAP[parts[0]]}"
    return "2026-01"


def classify_event(ev: dict[str, Any]) -> dict[str, Any]:
    t = f"{ev['title']} {ev['org']} {ev['summary']}".lower()
    t_body = f"{ev['title']} {ev['summary']}".lower()

    score = 0
    signals: list[str] = []

    if re.search(r"\b(hospital|medical center|healthcare|clinic|emergency room|ambulance|blood bank|health authority|nhs|health service|ivf)\b", t):
        score += 3
        signals.append("infraestructura_salud")
    if re.search(r"\b(power|electric|nuclear|atomic|water utility|grid|pipeline|oil|gas|energy|refinery)\b", t):
        score += 3
        signals.append("infraestructura_energia")
    if re.search(r"\b(airport|airline|aviation|rail|port authority|air traffic|metro|transit)\b", t):
        score += 2
        signals.append("transporte_critico")
    if re.search(r"\b(central bank|bank|securities|payment|clearing|credit|financial|insurer|insurance)\b", t):
        score += 2
        signals.append("sector_financiero")
    if re.search(r"\b(ministry|parliament|defense|defence|military|police|court|justice|embassy|federal|national agency|intelligence|customs|tax authority)\b", t):
        score += 2
        signals.append("gobierno_nacional")
    elif re.search(r"\b(municipality|municipal|city of|town of|county|council|school district|university)\b", t):
        score += 1
        signals.append("sector_publico_local")

    records = extract_records(f"{ev['title']} {ev['summary']}")
    fin_eur = extract_financial_eur(f"{ev['title']} {ev['summary']}")
    if (records and records >= 1_000_000) or (fin_eur and fin_eur >= 10_000_000) or "millions of" in t_body:
        score += 4
        signals.append("escala_masiva")
    elif (records and records >= 50_000) or re.search(r"\b(hundreds of thousands|tens of thousands)\b", t_body):
        score += 2
        signals.append("escala_alta")

    if re.search(r"\b(ransomware|file-encrypt|encrypt|extort|wiper)\b", t_body):
        score += 2
        signals.append("ransomware")
    downtime = bool(re.search(r"\b(offline|outage|shut down|shutdown|suspend\w*|suspension|halt\w*|paralyz\w*|cancel\w*|delay\w*|disrupt\w*|unavailable|emergency mode|paper|manual|divert\w*)\b", t_body))
    if downtime:
        score += 2
        signals.append("caida_operativa")
    if re.search(r"\b(passport\w*|medical record\w*|patient\w*|health data|ssn|social security|credit card\w*|bank account\w*|iban|biometric\w*|fraudulent transfers?|stolen funds)\b", t_body):
        score += 2
        signals.append("datos_sensibles")

    is_third_party = ev["is_dependent"] or bool(re.search(r"\b(shared it|provider|vendor|supplier|third[- ]party|multiple|several|dozens of|82 |hospital software|refrigeration)\b", t_body))
    if is_third_party:
        score += 2
        signals.append("efecto_cascada")

    # Mitigators
    if re.search(r"\b(deface|defacement|unauthorized content on the.*website|posted unauthorized content)\b", t_body):
        score -= 3
        signals.append("solo_defacement")
    is_precautionary = bool(re.search(r"\b(no disruption|no evidence|no personal data|remained safe|precaution|not affected|brief|short|no impact|contained quickly)\b", t_body))
    if is_precautionary:
        score -= 2
        signals.append("limitado_o_preventivo")
    is_alleged = bool(re.search(r"\b(alleged|suspected|possible|unconfirmed|reportedly|claim)\b", t_body))
    if is_alleged and score < 5:
        score -= 1
        signals.append("no_confirmado")

    tier = 1 if score >= 7 else (2 if score >= 4 else (3 if score >= 2 else 4))

    sectors = [name for name, pat in SECTOR_RULES if re.search(pat, t)] or ["Otros"]
    vectors = [name for name, pat in VECTOR_RULES if re.search(pat, t_body)]
    if ev["is_dependent"] and "Cadena de suministro" not in vectors:
        vectors.append("Cadena de suministro")
    if not vectors:
        vectors = ["Incidente genérico"]

    cia: list[str] = []
    if re.search(r"\b(refrigeration|temperature)\b", t_body):
        cia.append("OT/Físico")
    if re.search(r"\b(fraudulent transfers?|deface\w*|altered|manipulat\w*|unauthorized changes|tampered)\b", t_body):
        cia.append("Integridad")
    if downtime or "Ransomware" in vectors or "DDoS" in vectors:
        cia.append("Disponibilidad")
    if "Filtración de datos" in vectors or "Acceso no autorizado" in vectors or records:
        cia.append("Confidencialidad")
    if not cia:
        cia.append("Confidencialidad")

    confirmation = "precautionary" if is_precautionary else ("investigating" if is_alleged else "confirmed")

    # Cluster detection for major 2026 domino campaigns
    cluster_id: str | None = None
    cluster_role: str | None = None
    if ev["country"] == "Argentina" and re.search(r"(program consultores|shared it (?:service )?provider|external it provider|file-encrypting attack on a municipal it provider)", t):
        cluster_id = "ar-program-consultores-2026-10"
        cluster_role = "root" if "program consultores" in ev["org"].lower() else "victim"
    elif "marketing provider" in t_body and ev["country"] == "Japan":
        cluster_id = "jp-marketing-provider-2026-11"
        cluster_role = "victim"
    elif "refrigeration" in t_body:
        cluster_id = "eu-refrigeration-ot-2026-11"
        cluster_role = "victim"
    elif "ticketing provider" in t_body or "ticketing system" in t_body:
        cluster_id = "global-ticketing-2026"
        cluster_role = "victim"

    lon, lat = geolocate(ev["id"], ev["country"], ev["lead"], ev["title"])

    return {
        "id": ev["id"],
        "date": parse_month_iso(ev["month"]),
        "monthLabel": ev["month"],
        "country": ev["country"],
        "countryCode": ev["country_code"],
        "org": ev["org"],
        "location": ev["location"],
        "lat": lat,
        "lon": lon,
        "title": ev["title"],
        "summary": ev["summary"],
        "tier": tier,
        "score": score,
        "signals": signals,
        "sectors": sectors[:3],
        "vectors": vectors[:3],
        "cia": cia[:3],
        "origin": "cascade" if (ev["is_dependent"] or cluster_id is not None or "Cadena de suministro" in vectors) else "direct",
        "confirmation": confirmation,
        "clusterId": cluster_id,
        "clusterRole": cluster_role,
        "metrics": {
            "recordsExposed": records,
            "financialLossEur": fin_eur,
            "downtime": downtime,
        },
        "sources": ev["sources"][:3],
    }


def build_clusters_and_arcs(incidents: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    cluster_defs = {
        "ar-program-consultores-2026-10": {
            "id": "ar-program-consultores-2026-10",
            "name": "Program Consultores S.A. (Municipios de Argentina)",
            "country": "Argentina",
            "date": "2026-10",
            "tier": 1,
            "rootLat": -31.42,
            "rootLon": -64.18,
            "description": "Un ataque de ransomware sobre el proveedor compartido Program Consultores S.A. dejó fuera de línea sistemas administrativos y de cobro en decenas de municipios argentinos.",
        },
        "jp-marketing-provider-2026-11": {
            "id": "jp-marketing-provider-2026-11",
            "name": "Proveedor de Marketing Compartido (Japón)",
            "country": "Japan",
            "date": "2026-11",
            "tier": 1,
            "rootLat": 35.68,
            "rootLon": 139.76,
            "description": "Una brecha en un único proveedor de marketing expuso más de 56 millones de registros de clientes en grandes marcas y bancos japoneses (DHC, JINS, Shimamura, MUFG, Francfranc).",
        },
        "eu-refrigeration-ot-2026-11": {
            "id": "eu-refrigeration-ot-2026-11",
            "name": "Campaña Ciber-Física en Refrigeración (Europa)",
            "country": "Belgium",
            "date": "2026-11",
            "tier": 2,
            "rootLat": 50.85,
            "rootLon": 4.35,
            "description": "Manipulación remota de sistemas de refrigeración industrial en supermercados y carnicerías de Bélgica, Suiza y Eslovenia (con subidas de temperatura hasta 100 °C).",
        },
    }

    clusters: list[dict[str, Any]] = []
    arcs: list[dict[str, Any]] = []
    for cid, meta in cluster_defs.items():
        members = [i for i in incidents if i["clusterId"] == cid]
        if not members:
            continue
        root_inc = next((m for m in members if m["clusterRole"] == "root"), members[0])
        clusters.append({
            **meta,
            "rootIncidentId": root_inc["id"],
            "memberIds": [m["id"] for m in members],
            "affectedCount": len(members),
            "sampleOrgs": [m["org"] for m in members[:12]],
        })
        # Create representative arcs from root to distinct victim coordinates
        seen_coords: set[tuple[int, int]] = set()
        for m in members:
            key = (round(m["lat"]), round(m["lon"]))
            if key in seen_coords or (abs(m["lat"] - meta["rootLat"]) < 0.4 and abs(m["lon"] - meta["rootLon"]) < 0.4):
                continue
            seen_coords.add(key)
            arcs.append({
                "id": f"arc-{cid}-{m['id']}",
                "clusterId": cid,
                "tier": meta["tier"],
                "startLat": meta["rootLat"],
                "startLon": meta["rootLon"],
                "endLat": m["lat"],
                "endLon": m["lon"],
                "label": f"{meta['name']} → {m['org']}",
            })
            if len(seen_coords) >= 8:
                break

    # Add curated high-impact regional cascade arcs if few spread coordinates exist
    arcs.extend([
        {
            "id": "arc-jp-cascade-1",
            "clusterId": "jp-marketing-provider-2026-11",
            "tier": 1,
            "startLat": 35.68,
            "startLon": 139.76,
            "endLat": 34.69,
            "endLon": 135.50,
            "label": "Proveedor Marketing (Tokio) → Osaka",
        },
        {
            "id": "arc-eu-ot-ch",
            "clusterId": "eu-refrigeration-ot-2026-11",
            "tier": 2,
            "startLat": 50.85,
            "startLon": 4.35,
            "endLat": 46.95,
            "endLon": 7.45,
            "label": "Campaña Refrigeración OT → Suiza",
        },
        {
            "id": "arc-eu-ot-si",
            "clusterId": "eu-refrigeration-ot-2026-11",
            "tier": 2,
            "startLat": 50.85,
            "startLon": 4.35,
            "endLat": 46.18,
            "endLon": 13.73,
            "label": "Campaña Refrigeración OT → Eslovenia",
        },
    ])
    return clusters, arcs


def build_world_land(topo_path: Path, out_path: Path) -> None:
    topo = json.loads(topo_path.read_text(encoding="utf-8"))
    scale = topo["transform"]["scale"]
    translate = topo["transform"]["translate"]

    def decode_arc(arc: list[list[int]]) -> list[tuple[float, float]]:
        pts = []
        x, y = 0, 0
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * scale[0] + translate[0], y * scale[1] + translate[1]))
        return pts

    decoded_arcs = [decode_arc(a) for a in topo["arcs"]]

    def ring_coords(arc_indices: list[int]) -> list[tuple[float, float]]:
        coords: list[tuple[float, float]] = []
        for idx in arc_indices:
            pts = list(reversed(decoded_arcs[~idx])) if idx < 0 else decoded_arcs[idx]
            coords.extend(pts[1:] if coords else pts)
        return coords

    polys = []
    for geom in topo["objects"]["land"]["geometries"]:
        if geom["type"] == "Polygon":
            polys.append([ring_coords(r) for r in geom["arcs"]])
        elif geom["type"] == "MultiPolygon":
            for p in geom["arcs"]:
                polys.append([ring_coords(r) for r in p])

    def pip(lon: float, lat: float, ring: list[tuple[float, float]]) -> bool:
        inside = False
        n = len(ring)
        j = n - 1
        for i in range(n):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi):
                inside = not inside
            j = i
        return inside

    bboxes = []
    clean_polys = []
    for p in polys:
        outer = p[0]
        lons = [pt[0] for pt in outer]
        lats = [pt[1] for pt in outer]
        bboxes.append((min(lons), max(lons), min(lats), max(lats), outer, p[1:]))
        if len(outer) < 5:
            continue
        if sum(lats) / len(lats) < -65:
            continue
        step = 2 if len(outer) > 35 else 1
        ring = [(round(lo, 1), round(la, 1)) for lo, la in outer[::step]]
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        flat: list[float] = []
        for lo, la in ring:
            flat.extend([lo, la])
        clean_polys.append(flat)

    # Dense Fibonacci sphere dots (~2,600 land dots for ultra crisp 3D WebGL dot-matrix)
    n_samples = 9500
    golden = math.pi * (3.0 - math.sqrt(5.0))
    land_dots: list[list[float]] = []
    for i in range(n_samples):
        y = 1.0 - (i / float(n_samples - 1)) * 2.0
        lat = math.degrees(math.asin(max(-1.0, min(1.0, y))))
        if lat < -60:
            continue
        lon = ((math.degrees(golden * i) + 180) % 360) - 180
        for minx, maxx, miny, maxy, outer, holes in bboxes:
            if minx <= lon <= maxx and miny <= lat <= maxy:
                if pip(lon, lat, outer) and not any(pip(lon, lat, h) for h in holes):
                    land_dots.append([round(lon, 2), round(lat, 2)])
                    break

    out_path.write_text(
        json.dumps({"polys": clean_polys, "dots": land_dots}, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote {out_path} ({len(clean_polys)} polygons, {len(land_dots)} Fibonacci land dots)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, help="Path to local KonBriefing HTML")
    parser.add_argument("--fetch", action="store_true", help="Download latest HTML from KonBriefing")
    parser.add_argument("--land", type=Path, help="Optional TopoJSON land-110m.json to generate world-land.json")
    parser.add_argument("--out-dir", type=Path, default=Path("public/data"))
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)

    if args.fetch:
        req = urllib.request.Request(KONBRIEFING_URL, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
    elif args.input:
        html = args.input.read_text(encoding="utf-8", errors="ignore")
    else:
        raise SystemExit("Provide --input <file.html> or --fetch")

    soup = BeautifulSoup(html, "html.parser")
    raw_events: list[dict[str, Any]] = []
    for m in soup.select(".kb-timeline-month"):
        m_title = m.select_one(".kb-timeline-month-title")
        month = m_title.get_text(" ", strip=True) if m_title else "2026"
        for ev in m.select(".kb-timeline-event"):
            ev_id = ev.get("id", "")
            is_dep = "kb-timeline-dependent" in (ev.get("class") or [])
            flag_el = ev.select_one(".kb-event-meta img")
            flag_alt = flag_el.get("alt", "") if flag_el else ""
            country = flag_alt.replace("Flag ", "").strip() or "Global"
            country_code = ""
            if flag_el and flag_el.get("src"):
                mm = re.search(r"/flags/([^/.]+)", flag_el["src"])
                if mm:
                    country_code = mm.group(1).upper()
            title_el = ev.select_one(".kb-event-title")
            lead_el = ev.select_one(".kb-event-lead")
            text_el = ev.select_one(".kb-event-text")
            lead = lead_el.get_text(" ", strip=True) if lead_el else ""
            parts = re.split(r"\s+[–—]\s+", lead, maxsplit=1)
            org = parts[0].strip() if parts else lead
            location = parts[1].strip() if len(parts) > 1 else ""
            sources = [
                {"label": a.get_text(" ", strip=True), "url": a.get("href", "")}
                for a in ev.select(".kb-event-source a")
                if a.get("href")
            ]
            raw_events.append({
                "id": ev_id,
                "month": month,
                "country": country,
                "country_code": country_code,
                "is_dependent": is_dep,
                "title": title_el.get_text(" ", strip=True) if title_el else "",
                "lead": lead,
                "org": org,
                "location": location,
                "summary": text_el.get_text(" ", strip=True) if text_el else "",
                "sources": sources,
            })

    incidents = [classify_event(e) for e in raw_events]
    relax_overlaps(incidents)
    clusters, arcs = build_clusters_and_arcs(incidents)

    # Identify top landmark incident IDs for quick spotlight navigation
    landmark_queries = [
        "crédit mutuel arkéa",
        "program consultores",
        "nitori holdings",
        "woolworths group",
        "changi airport",
        "rakuten securities",
        "kepco",
        "monash ivf",
        "speecan raiden",
        "salamerija alpija",
        "osaic wealth",
        "municipalidad de ushuaia",
    ]
    featured_ids: list[str] = []
    for q in landmark_queries:
        match = next((i["id"] for i in incidents if q in f"{i['org']} {i['title']}".lower()), None)
        if match and match not in featured_ids:
            featured_ids.append(match)

    tier_counts = {str(t): sum(1 for i in incidents if i["tier"] == t) for t in (1, 2, 3, 4)}
    output = {
        "meta": {
            "source": KONBRIEFING_URL,
            "generatedAt": "2026-12-14",
            "totalIncidents": len(incidents),
            "countriesCount": len({i["country"] for i in incidents}),
            "tierCounts": tier_counts,
            "featuredIds": featured_ids,
        },
        "clusters": clusters,
        "arcs": arcs,
        "incidents": incidents,
    }

    inc_path = args.out_dir / "incidents.json"
    inc_path.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {inc_path} ({len(incidents)} incidents, {len(clusters)} clusters, {len(arcs)} arcs, tiers={tier_counts})")

    if args.land and args.land.exists():
        build_world_land(args.land, args.out_dir / "world-land.json")


if __name__ == "__main__":
    main()
