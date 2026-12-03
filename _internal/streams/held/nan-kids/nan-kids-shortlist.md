# Nan with kids: shortlist (same rules as the café and restaurant batches)

> Checked: **2026-12-03** · rules: `_internal/VERIFICATION-POLICY.md` + `_internal/streams/PLACE-SCHEMA-v1.md`
> No Google Maps / Street View data was used for any value. A venue's own Facebook page or an official site = tier A, a municipality page = tier B, Wongnai and guide sites = tier F, news = tier F, OpenStreetMap = tier D. Geo comes only from the place's own OSM node/way; Wongnai coordinates are never used.
> Page: `top10-kids-attractions-nan` (TH + EN). The slug says "top10" only because the layout keys its TouristAttraction JSON-LD on `/^top10-(kids-)?attractions-/`. The title and h1 say **3** and say why.

## Ranking criteria (3 lines)
1. Evidence of what a child can actually do there (feeding animals, a playground, a short easy trail), not "nice for the family" prose. An ordinary temple or viewpoint does not count.
2. Evidence it is open now: the venue's own dated post or an official notice, newest first. A notice older than the 90/180-day windows is shown with its date and flagged, not hidden.
3. Easy to reach on a normal Nan trip (in town first, then a short drive, then a long drive on a mountain road). No place here carries an affiliate link; commission plays no part.

## Kept: 3 places (order below = list order)

| # | Place | Area | Evidence for kids | Status evidence | OSM own element | Notes |
|---|---|---|---|---|---|---|
| 1 | **ไร่ปางแกะ at กิ่วม่วง** (Rai Pang Kae) | Du Phong, Santi Suk (outside town, car needed) | Wongnai review (Dec 2025): feed the sheep 40 baht; children up to 100 cm free | **Own FB post 2026-12-03**: open daily 08:00–18:00 (tier A) | none found → **no geo** | Only place with the venue's own fresh post. One Wongnai rating (4.0) so no rating shown on the card. Age range, toilets, animal-safety, strollers: unknown |
| 2 | **สวนศรีเมือง** (Sri Mueang Park) | Old town, between Kha Luang and Sumon Thewarat Rd | Naewna (18 Nov 2025) lists a safe children's playground; municipality page lists the facilities | Municipality notice 13 Nov 2025: most areas open from 17 Nov 2025, 05:00–22:00. **No 2026 notice found** | way/246677200 (leisure=park, centroid used, `precision: site`) | Easiest to reach but evidence is older than #1. Playground "open and in use" is **not** confirmed. Entry fee and step-free access: unknown |
| 3 | **น้ำตกสะปัน** (Namtok Sapan) | Dong Phaya, Bo Kluea (far, car or motorbike) | Guide site (Jul 2026): stairs and handrails on steep parts, short walk. Same guide: **no lifeguard, slick rocks** | None for 2026. Route 1256 (Pua–Bo Kluea) closed by landslides Jul–Aug 2026 | node/11183817290 | Wongnai 4.3 from 15 ratings. **Fee conflict kept visible:** guide says free, Wongnai says adult 100 / child 50 (latest reviews 2022). No source calls it child-friendly, so `kidFriendly` is `unknown` |

Why 3 and not 10: the brief allowed 3–10 genuinely kid-good places and said not to pad. Ordinary temples, viewpoints and museums are in the main attractions list already. Every place here has a place file and its own deep page.

## Checked and dropped / held

| Place | Reason | Evidence (seenAt 2026-12-03) |
|---|---|---|
| Nan National Museum | The only kid item found was a one-off workshop on 3 Dec tied to the Wat Phumin festival; no standing children's programme | FB / news search |
| Sao Din Na Noi / Khok Suea | Hot, uneven ground, little shade, children must be supervised near drops; no 2026 notice of status. Already in the main attractions list as a sight, not a kids place | Park page, guide sites |
| Doi Phu Kha National Park (Viewpoint 1715) | Not a kids attraction: mountain road, cold at altitude, Route 1256 closure history | DPK page, Siamrath 2026-11-28 |
| Wang Nam Pua | Evidence is from 2023 only; nothing current | Wongnai, news |
| Nan riverside park / river promenade | Weak: no dated source for any child facility | Search |
| Nam Wa rafting | Not suitable for young children; no age policy found | Wongnai |
| ฟาร์มแกะแดนพนา | No source found for status or identity | FB search |
| Zoo / elephant camp / strawberry farm / horse riding / children's museum | **None found in Nan** with a verifiable page. Not listed rather than guessed | Wongnai + FB + web search |

## Things the main room should know
- **Three kept, nothing padded.** If you want a "top 10" you need new kid-specific places with sources; adding temples would break the rule in the brief.
- **Rai Pang Kae has no geo** (no OSM element of its own), so the card has no lat/lng and no map pin; the farm's address is shown as text. The Facebook profile link on the card is the farm's own page.
- **Sri Mueang Park's pin is the OSM park way centroid** (`precision: site`): it is a park, not a point venue.
- **Dates and ages are all flagged `unknown`** unless sourced: stroller access, toilets, age range, animal safety (Rai Pang Kae), step-free entrance (Sri Mueang Park). The deep pages say so plainly.
- **Rai Pang Kae price is from one Wongnai review (Dec 2025)**; check-place reports its price `expired` (>90 days) → confidence `unknown`. The page says "almost a year old, call to confirm". Phone number comes from the farm's own page.
- **No hero image** on the kids list: nothing with a verified licence. The `eat-ranking` layout renders without one.
- **Categories:** `nan-see-sri-mueang-park` and `nan-see-sapan-waterfall` are category `see` (allowed by the brief); only Rai Pang Kae is category `kids`.
- **Contradictions to check in the four existing deep pages (prose left alone as asked):** `wat-phumin-guide` says "daily about 06.00–18.00" while other sources run to 20:00 (the list and the place file show the conflict); `wat-phrathat-chae-haeng` also says "about 06.00–18.00" (fine, but no source from the temple itself); `doi-phu-kha-national-park` leans on the ทะเลหมอก (sea of mist) framing, which I removed from the list page, and I did not read whether it mentions the 2026 Route 1256 closure; `sao-din-na-noi` fees match the list.
