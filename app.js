const NOTE_FREQ = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88
};

const CHORDS = {
  C: { muted: ["x", "3", "2", "0", "1", "0"], fingers: [[5, 1, 1], [4, 2, 2], [2, 3, 3]] },
  G: { muted: ["3", "2", "0", "0", "0", "3"], fingers: [[6, 3, 2], [5, 2, 1], [1, 3, 3]] },
  D: { muted: ["x", "x", "0", "2", "3", "2"], fingers: [[3, 2, 1], [2, 3, 3], [1, 2, 2]] },
  A: { muted: ["x", "0", "2", "2", "2", "0"], fingers: [[4, 2, 1], [3, 2, 2], [2, 2, 3]] },
  E: { muted: ["0", "2", "2", "1", "0", "0"], fingers: [[5, 2, 2], [4, 2, 3], [3, 1, 1]] },
  F: { muted: ["1", "3", "3", "2", "1", "1"], fingers: [[6, 1, 1], [5, 3, 3], [4, 3, 4], [3, 2, 2], [2, 1, 1], [1, 1, 1]] },
  Am: { muted: ["x", "0", "2", "2", "1", "0"], fingers: [[4, 2, 2], [3, 2, 3], [2, 1, 1]] },
  Em: { muted: ["0", "2", "2", "0", "0", "0"], fingers: [[5, 2, 2], [4, 2, 3]] },
  Dm: { muted: ["x", "x", "0", "2", "3", "1"], fingers: [[3, 2, 2], [2, 3, 3], [1, 1, 1]] }
};

const JIANPU_TO_NOTE = {
  "1": { name: "C4", midi: 60 },
  "2": { name: "D4", midi: 62 },
  "3": { name: "E4", midi: 64 },
  "4": { name: "F4", midi: 65 },
  "5": { name: "G4", midi: 67 },
  "6": { name: "A4", midi: 69 },
  "7": { name: "B4", midi: 71 }
};

const sampleScore = `Title: 小星星练习
BPM: 92
Time: 4/4
Key: C

[C]Twinkle [F]twinkle [C]little [G]star
| C / / / | F / C / | G / C / | C / / / |
| Am / F / | C / G / | C / / / |

e|-----0-0---3-3---1-1---0-----|
B|-1-1-----------------------3--|
G|------------------------------|
D|------------------------------|
A|------------------------------|
E|------------------------------|`;

const els = {
  scoreInput: document.querySelector("#scoreInput"),
  parseStatus: document.querySelector("#parseStatus"),
  songTitle: document.querySelector("#songTitle"),
  songBpm: document.querySelector("#songBpm"),
  songTime: document.querySelector("#songTime"),
  songKey: document.querySelector("#songKey"),
  tempoRange: document.querySelector("#tempoRange"),
  tempoLabel: document.querySelector("#tempoLabel"),
  previewStatus: document.querySelector("#previewStatus"),
  scorePreview: document.querySelector("#scorePreview"),
  beatGrid: document.querySelector("#beatGrid"),
  chordList: document.querySelector("#chordList"),
  chordCount: document.querySelector("#chordCount"),
  chordDiagram: document.querySelector("#chordDiagram"),
  progressFill: document.querySelector("#progressFill"),
  progressText: document.querySelector("#progressText"),
  currentBeat: document.querySelector("#currentBeat"),
  playBtn: document.querySelector("#playBtn"),
  stopBtn: document.querySelector("#stopBtn"),
  metronomeBtn: document.querySelector("#metronomeBtn"),
  loadSampleBtn: document.querySelector("#loadSampleBtn"),
  fileInput: document.querySelector("#fileInput"),
  smartSlow: document.querySelector("#smartSlow"),
  micBtn: document.querySelector("#micBtn"),
  micStatus: document.querySelector("#micStatus"),
  detectedNote: document.querySelector("#detectedNote"),
  detectedFreq: document.querySelector("#detectedFreq"),
  needle: document.querySelector("#needle")
};

let parsed = { title: "-", bpm: 90, time: "4/4", key: "-", chords: [], beats: [], lyricLines: [], measures: [], tabLines: [], tabEvents: [], staffEvents: [] };
let audioCtx;
let analyser;
let micSource;
let animationId;
let playTimer;
let metronomeTimer;
let currentIndex = -1;
let selectedString = "E2";
let lastDetected = null;

function parseScore(text) {
  const lines = text.split(/\r?\n/);
  const meta = { title: "未命名练习", bpm: 90, time: "4/4", key: "-" };
  const chordSet = new Set();
  const beats = [];
  const lyricLines = [];
  const measures = [];
  const tabLines = [];
  const tabBlocks = [];
  let currentTabBlock = [];
  const staffEvents = [];
  const chordPattern = /\b[A-G](?:#|b)?m?(?:maj7|m7|7|sus4|add9|dim|aug)?\b/g;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushTabBlock(currentTabBlock, tabBlocks);
      currentTabBlock = [];
      continue;
    }
    const notationLine = readNotationLine(line);
    if (notationLine) {
      staffEvents.push(...parseJianpuLine(notationLine, staffEvents.length));
      continue;
    }

    const metaMatch = line.match(/^(title|song|bpm|tempo|time|key)\s*:\s*(.+)$/i);
    if (metaMatch) {
      const name = metaMatch[1].toLowerCase();
      const value = metaMatch[2].trim();
      if (name === "title" || name === "song") meta.title = value;
      if (name === "bpm" || name === "tempo") meta.bpm = Number.parseInt(value, 10) || meta.bpm;
      if (name === "time") meta.time = value;
      if (name === "key") meta.key = value;
      continue;
    }

    const bracketChords = [...line.matchAll(/\[([A-G][#b]?m?(?:maj7|m7|7|sus4|add9|dim|aug)?)\]/g)].map((m) => m[1]);
    bracketChords.forEach((chord) => chordSet.add(chord));
    if (bracketChords.length) lyricLines.push(parseChordLyricLine(line));

    if (line.includes("|")) {
      const tabMatch = line.match(/^([eBGDAE])\|(.*)$/);
      if (tabMatch) {
        const tabLine = { string: tabMatch[1], body: tabMatch[2] };
        tabLines.push(tabLine);
        currentTabBlock.push(tabLine);
        if (currentTabBlock.length === 6) {
          flushTabBlock(currentTabBlock, tabBlocks);
          currentTabBlock = [];
        }
        continue;
      }
      flushTabBlock(currentTabBlock, tabBlocks);
      currentTabBlock = [];
      const bars = line.split("|").map((part) => part.trim()).filter(Boolean);
      bars.forEach((bar) => {
        const rawTokens = bar.match(/[A-G](?:#|b)?m?(?:maj7|m7|7|sus4|add9|dim|aug)?|\/|-/g) || [];
        const slots = rawTokens.length ? rawTokens : ["/", "/", "/", "/"];
        let currentChord = beats.at(-1)?.chord || [...chordSet][0] || "C";
        const measure = { index: measures.length + 1, beats: [] };
        slots.forEach((token) => {
          if (token !== "/" && token !== "-") {
            currentChord = token;
            chordSet.add(token);
          }
          const beat = { chord: currentChord, expected: chordRootToNote(currentChord), status: "pending", measure: measure.index };
          beats.push(beat);
          measure.beats.push(currentChord);
        });
        measures.push(measure);
      });
    } else {
      const inline = line.replace(/\[[^\]]+\]/g, " ").match(chordPattern) || [];
      inline.forEach((chord) => chordSet.add(chord));
    }
  }
  flushTabBlock(currentTabBlock, tabBlocks);

  const tabEvents = parseTabEvents(tabBlocks.length ? tabBlocks[0] : tabLines);

  if (tabEvents.length) {
    beats.splice(0, beats.length, ...tabEvents.map((event, index) => ({
      chord: `${event.string}${event.fret}`,
      expected: event.noteLetter,
      status: "pending",
      measure: event.measure,
      tabIndex: index,
      isRest: false
    })));
  } else if (staffEvents.length) {
    beats.splice(0, beats.length, ...staffEvents.map((event, index) => ({
      chord: event.isRest ? "休止" : event.note,
      expected: event.letter,
      status: "pending",
      measure: event.measure,
      staffIndex: index,
      isRest: event.isRest
    })));
  } else if (!beats.length) {
    [...chordSet].forEach((chord) => beats.push({ chord, expected: chordRootToNote(chord), status: "pending" }));
  }

  return {
    ...meta,
    chords: [...chordSet].filter((item) => item !== "/").sort(),
    beats: beats.slice(0, 96),
    lyricLines,
    measures,
    tabLines,
    tabEvents,
    staffEvents: staffEvents.slice(0, 96)
  };
}

function flushTabBlock(block, blocks) {
  if (block.length) blocks.push([...block]);
}

function parseTabEvents(lines) {
  if (!lines.length) return [];
  const ordered = orderTabLines(lines);
  const maxLength = Math.max(...ordered.map((line) => line.body.length));
  const measureStarts = getTabMeasureStarts(ordered);
  const events = [];
  for (let col = 0; col < maxLength; col += 1) {
    const columnNotes = [];
    const measure = measureForColumn(col, measureStarts);
    ordered.forEach((line) => {
      const char = line.body[col] || "";
      if (!/\d/.test(char)) return;
      let rawFret = char;
      let end = col + 1;
      while (/\d/.test(line.body[end] || "")) {
        rawFret += line.body[end];
        end += 1;
      }
      if (col > 0 && /\d/.test(line.body[col - 1] || "")) return;
      const fret = Number(rawFret);
      const note = noteFromTab(line.string, fret);
      columnNotes.push({
        index: events.length,
        string: line.string,
        fret,
        fretText: rawFret,
        note,
        noteLetter: note.replace(/\d/g, "").replace("#", ""),
        column: col,
        measure
      });
    });
    if (columnNotes.length) events.push(...columnNotes);
  }
  return events.slice(0, 160).map((event, index) => ({ ...event, index }));
}

function getTabMeasureStarts(lines) {
  const maxLength = getTabBodyLength(lines);
  const explicitBars = new Set([0]);
  lines.forEach((line) => {
    [...line.body].forEach((char, index) => {
      if (char === "|" && index + 1 < maxLength) explicitBars.add(index + 1);
    });
  });
  const explicit = [...explicitBars].filter((item) => item < maxLength).sort((a, b) => a - b);
  if (explicit.length > 1) return explicit;

  const noteColumns = [];
  for (let col = 0; col < maxLength; col += 1) {
    if (lines.some((line) => /\d/.test(line.body[col] || "") && !/\d/.test(line.body[col - 1] || ""))) {
      noteColumns.push(col);
    }
  }
  const starts = [0];
  noteColumns.forEach((col, index) => {
    if (index > 0 && index % 4 === 0) starts.push(col);
  });
  return starts;
}

function getTabBodyLength(lines) {
  return Math.max(...lines.map((line) => line.body.replace(/\|+$/g, "").length), 0);
}

function measureForColumn(col, starts) {
  let measure = 1;
  starts.forEach((start, index) => {
    if (col >= start) measure = index + 1;
  });
  return measure;
}

function orderTabLines(lines) {
  const order = ["e", "B", "G", "D", "A", "E"];
  return [...lines].sort((a, b) => order.indexOf(a.string) - order.indexOf(b.string));
}

function noteFromTab(stringName, fret) {
  const openMidi = { E: 40, A: 45, D: 50, G: 55, B: 59, e: 64 };
  return midiToNoteName((openMidi[stringName] || 64) + fret);
}

function readNotationLine(line) {
  const labelMatch = line.match(/^(notation|jianpu|简谱|melody)\s*:\s*(.+)$/i);
  if (labelMatch) return labelMatch[2].trim();
  if (/^[\d\s|.\-,'_]+$/.test(line) && /[1-7]/.test(line)) return line;
  return "";
}

function parseJianpuLine(line, offset) {
  const events = [];
  let measure = 1;
  let lastNote = null;
  const tokens = line.match(/\||[0-7](?:[.,']*)|-|_/g) || [];
  tokens.forEach((token) => {
    if (token === "|") {
      measure += 1;
      return;
    }
    if (token === "-" || token === "_") {
      if (lastNote) {
        events.push({ ...lastNote, index: offset + events.length, label: "-", isHold: true, measure });
      }
      return;
    }
    if (token.startsWith("0")) {
      events.push({ index: offset + events.length, label: "0", note: "Rest", letter: "", midi: null, isRest: true, measure });
      lastNote = null;
      return;
    }
    const degree = token[0];
    const octaveMarks = token.slice(1);
    const base = JIANPU_TO_NOTE[degree];
    if (!base) return;
    const octaveShift = (octaveMarks.match(/'/g) || []).length - (octaveMarks.match(/[.,]/g) || []).length;
    const midi = base.midi + octaveShift * 12;
    const note = midiToNoteName(midi);
    lastNote = {
      index: offset + events.length,
      label: token,
      note,
      letter: note.replace(/\d/g, "").replace("#", ""),
      midi,
      isRest: false,
      measure
    };
    events.push(lastNote);
  });
  return events;
}

function midiToNoteName(midi) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function parseChordLyricLine(line) {
  const units = [];
  let cursor = 0;
  let currentChord = "";
  const matches = [...line.matchAll(/\[([^\]]+)\]/g)];
  matches.forEach((match) => {
    const plain = line.slice(cursor, match.index);
    if (plain) units.push(...splitLyricText(plain, currentChord));
    currentChord = match[1];
    cursor = match.index + match[0].length;
  });
  const tail = line.slice(cursor);
  if (tail) units.push(...splitLyricText(tail, currentChord));
  return units.filter((unit) => unit.word.length || unit.chord.length);
}

function splitLyricText(text, chord) {
  return text.split(/(\s+)/).filter(Boolean).map((word, index) => ({
    chord: index === 0 ? chord : "",
    word
  }));
}

function chordRootToNote(chord) {
  const root = chord.match(/[A-G][#b]?/)?.[0] || "C";
  return root.replace("b", "").replace("#", "");
}

function renderParsed() {
  els.songTitle.textContent = parsed.title;
  els.songBpm.textContent = parsed.bpm;
  els.songTime.textContent = parsed.time;
  els.songKey.textContent = parsed.key;
  els.tempoRange.value = parsed.bpm;
  els.tempoLabel.textContent = parsed.bpm;
  els.parseStatus.textContent = `${parsed.beats.length} 拍`;
  els.previewStatus.textContent = `${parsed.tabEvents.length} 个六线谱音 / ${parsed.lyricLines.length} 行歌词 / ${parsed.measures.length} 小节`;
  els.chordCount.textContent = `${parsed.chords.length} 个`;

  els.chordList.innerHTML = "";
  parsed.chords.forEach((chord, index) => {
    const button = document.createElement("button");
    button.className = "chord-chip";
    button.type = "button";
    button.textContent = chord;
    button.addEventListener("click", () => selectChord(chord));
    els.chordList.appendChild(button);
    if (index === 0) selectChord(chord);
  });

  if (!parsed.chords.length) {
    els.chordDiagram.textContent = "暂未识别到和弦";
  }

  els.beatGrid.innerHTML = "";
  parsed.beats.forEach((beat, index) => {
    const cell = document.createElement("div");
    cell.className = "beat";
    cell.dataset.index = index;
    cell.innerHTML = `<small>${index + 1}</small><strong>${escapeHtml(beat.chord)}</strong>`;
    els.beatGrid.appendChild(cell);
  });
  renderScorePreview();
  updateProgress(0);
}

function renderScorePreview() {
  if (!parsed.beats.length && !parsed.lyricLines.length && !parsed.tabLines.length) {
    els.scorePreview.innerHTML = `<div class="preview-empty">粘贴谱子后会在这里生成更易读的预览。</div>`;
    return;
  }

  const metaHtml = `
    <div class="preview-meta">
      <span>${escapeHtml(parsed.title)}</span>
      <span>${escapeHtml(String(parsed.bpm))} BPM</span>
      <span>${escapeHtml(parsed.time)}</span>
      <span>Key ${escapeHtml(parsed.key)}</span>
    </div>`;

  const staffHtml = parsed.staffEvents.length ? renderStaffSvg(parsed.staffEvents) : "";

  const lyricHtml = parsed.lyricLines.length ? `
    <div class="lyric-score">
      ${parsed.lyricLines.map((line) => `
        <div class="lyric-line">
          ${line.map((unit) => `
            <span class="lyric-unit">
              <span class="chord-above">${escapeHtml(unit.chord)}</span>
              <span class="word">${escapeHtml(unit.word)}</span>
            </span>`).join("")}
        </div>`).join("")}
    </div>` : "";

  const measureHtml = parsed.measures.length ? `
    <div class="measure-score">
      ${parsed.measures.map((measure) => `
        <div class="measure-card" data-measure="${measure.index}">
          <small>小节 ${measure.index}</small>
          <div class="measure-beats">
            ${measure.beats.map((chord) => `<span>${escapeHtml(chord)}</span>`).join("")}
          </div>
        </div>`).join("")}
    </div>` : "";

  const tabHtml = parsed.tabLines.length ? renderTabScore(parsed.tabLines) : "";

  els.scorePreview.innerHTML = metaHtml + tabHtml + lyricHtml + measureHtml + staffHtml;
}

function renderTabScore(lines) {
  const ordered = orderTabLines(lines);
  const measureStarts = getTabMeasureStarts(ordered);
  const maxLength = getTabBodyLength(ordered);
  const ranges = getTabMeasureRanges(measureStarts, maxLength);
  const measureLabels = ranges.map((range, index) => {
    return `<span style="--tab-measure-width:${measureWidth(range)}ch">小节 ${index + 1}</span>`;
  }).join("");
  return `
    <div class="tab-score" role="img" aria-label="吉他六线谱预览">
      <div class="tab-measure-ruler">
        <span></span>
        <div>${measureLabels}</div>
      </div>
      ${ordered.map((line) => `
        <div class="tab-line">
          <span class="tab-string">${escapeHtml(line.string)}</span>
          <span class="tab-body">${renderTabBody(line, ranges)}</span>
        </div>`).join("")}
    </div>`;
}

function getTabMeasureRanges(starts, maxLength) {
  return starts.map((start, index) => ({
    index: index + 1,
    start,
    end: starts[index + 1] ?? maxLength
  }));
}

function measureWidth(range) {
  return Math.max(12, range.end - range.start + 1);
}

function renderTabBody(line, ranges) {
  return ranges.map((range) => {
    let segment = "";
    for (let col = range.start; col < range.end; col += 1) {
      const char = line.body[col];
      if (/\d/.test(char)) {
        let rawFret = char;
        let end = col + 1;
        while (end < range.end && /\d/.test(line.body[end] || "")) {
          rawFret += line.body[end];
          end += 1;
        }
        const event = parsed.tabEvents.find((item) => item.string === line.string && item.column === col && item.fretText === rawFret);
        segment += `<span class="tab-note" data-tab-index="${event?.index ?? ""}">${escapeHtml(rawFret)}</span>`;
        col = end - 1;
      } else {
        segment += escapeHtml(char && char !== "|" ? char : "-");
      }
    }
    return `<span class="tab-measure" data-tab-measure="${range.index}" style="--tab-measure-width:${measureWidth(range)}ch">${segment}</span>`;
  }).join("");
}

function renderStaffSvg(events) {
  const noteGap = 48;
  const left = 72;
  const top = 28;
  const lineGap = 10;
  const width = Math.max(760, left + events.length * noteGap + 42);
  const height = 150;
  const staffLines = Array.from({ length: 5 }, (_, index) => {
    const y = top + index * lineGap;
    return `<line x1="42" y1="${y}" x2="${width - 24}" y2="${y}" />`;
  }).join("");
  const noteHtml = events.map((event, index) => {
    const x = left + index * noteGap;
    const y = event.isRest ? top + lineGap * 2 : staffYFromMidi(event.midi, top, lineGap);
    const bar = index > 0 && event.measure !== events[index - 1].measure
      ? `<line class="staff-bar" x1="${x - noteGap / 2}" y1="${top}" x2="${x - noteGap / 2}" y2="${top + lineGap * 4}" />`
      : "";
    if (event.isRest) {
      return `${bar}<g class="staff-note" data-staff-index="${event.index}"><rect x="${x - 8}" y="${y - 5}" width="16" height="8" rx="2" /><text x="${x}" y="${height - 18}">${escapeHtml(event.label)}</text></g>`;
    }
    return `${bar}<g class="staff-note" data-staff-index="${event.index}">
      ${ledgerLinesFor(event.midi, x, top, lineGap)}
      <ellipse cx="${x}" cy="${y}" rx="9" ry="6" transform="rotate(-18 ${x} ${y})" />
      <line x1="${x + 8}" y1="${y}" x2="${x + 8}" y2="${Math.min(y, top + lineGap * 2) - 34}" />
      <text x="${x}" y="${height - 18}">${escapeHtml(event.label)}</text>
      <title>${escapeHtml(event.note)}</title>
    </g>`;
  }).join("");

  return `
    <div class="staff-score" role="img" aria-label="五线谱预览">
      <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
        <g class="staff-lines">${staffLines}</g>
        <text class="staff-clef" x="14" y="${top + lineGap * 3.35}">G</text>
        ${noteHtml}
      </svg>
    </div>`;
}

function staffYFromMidi(midi, top, lineGap) {
  const bottomLineMidi = 64;
  return top + lineGap * 4 - ((midi - bottomLineMidi) * lineGap) / 2;
}

function ledgerLinesFor(midi, x, top, lineGap) {
  const y = staffYFromMidi(midi, top, lineGap);
  const lines = [];
  if (midi <= 60) {
    for (let lineMidi = 60; lineMidi >= midi; lineMidi -= 2) {
      const lineY = staffYFromMidi(lineMidi, top, lineGap);
      if (lineY > top + lineGap * 4) lines.push(`<line class="ledger-line" x1="${x - 13}" y1="${lineY}" x2="${x + 13}" y2="${lineY}" />`);
    }
  }
  if (y < top) {
    for (let lineMidi = 77; lineMidi <= midi; lineMidi += 2) {
      const lineY = staffYFromMidi(lineMidi, top, lineGap);
      if (lineY < top) lines.push(`<line class="ledger-line" x1="${x - 13}" y1="${lineY}" x2="${x + 13}" y2="${lineY}" />`);
    }
  }
  return lines.join("");
}

function highlightTabNotes(text) {
  return escapeHtml(text).replace(/(\d+)/g, "<strong>$1</strong>");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function selectChord(chord) {
  document.querySelectorAll(".chord-chip").forEach((button) => {
    button.classList.toggle("active", button.textContent === chord);
  });
  const base = CHORDS[chord] || CHORDS[chord.replace(/7|sus4|add9|maj7|m7/g, "")] || CHORDS.C;
  els.chordDiagram.innerHTML = `
    <div class="diagram">
      <div class="diagram-title">${chord}</div>
      <div class="muted-strings">${base.muted.map((item) => `<span>${item}</span>`).join("")}</div>
      <div class="fretboard">
        ${base.fingers.map(([stringNo, fret, finger]) => {
          const col = 7 - stringNo;
          return `<span class="finger" style="grid-column:${col};grid-row:${fret};">${finger}</span>`;
        }).join("")}
      </div>
    </div>`;
}

function updateFromInput() {
  parsed = parseScore(els.scoreInput.value);
  renderParsed();
}

function ensureAudio() {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

function tickSound(frequency = 880) {
  const ctx = ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.075);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.085);
}

function startPractice() {
  stopPractice();
  if (!parsed.beats.length) return;
  currentIndex = -1;
  parsed.beats.forEach((beat) => beat.status = "pending");
  const step = () => {
    currentIndex += 1;
    if (currentIndex >= parsed.beats.length) {
      stopPractice(false);
      return;
    }
    markBeat(currentIndex);
    tickSound(currentIndex % 4 === 0 ? 1050 : 760);
    scoreCurrentBeat();
    playTimer = window.setTimeout(step, 60000 / Number(els.tempoRange.value));
  };
  step();
}

function stopPractice(reset = true) {
  window.clearTimeout(playTimer);
  playTimer = null;
  if (reset) {
    currentIndex = -1;
    els.currentBeat.textContent = "未开始";
    document.querySelectorAll(".beat").forEach((cell) => cell.classList.remove("active"));
    document.querySelectorAll(".measure-card").forEach((card) => card.classList.remove("active"));
    document.querySelectorAll(".tab-note").forEach((note) => note.classList.remove("active"));
    document.querySelectorAll(".tab-measure").forEach((line) => line.classList.remove("active"));
    document.querySelectorAll(".staff-note").forEach((note) => note.classList.remove("active"));
    updateProgress(0);
  }
}

function markBeat(index) {
  document.querySelectorAll(".beat").forEach((cell) => cell.classList.toggle("active", Number(cell.dataset.index) === index));
  const beat = parsed.beats[index];
  els.currentBeat.textContent = parsed.tabEvents.length ? `第 ${index + 1} 个TAB音：${beat.chord}` : parsed.staffEvents.length ? `第 ${index + 1} 音：${beat.chord}` : `第 ${index + 1} 拍：${beat.chord}`;
  document.querySelectorAll(".measure-card").forEach((card) => {
    card.classList.toggle("active", Number(card.dataset.measure) === beat.measure);
  });
  document.querySelectorAll(".tab-note").forEach((note) => {
    note.classList.toggle("active", Number(note.dataset.tabIndex) === beat.tabIndex);
  });
  document.querySelectorAll(".tab-measure").forEach((line) => {
    line.classList.toggle("active", Number(line.dataset.tabMeasure) === beat.measure);
  });
  document.querySelectorAll(".staff-note").forEach((note) => {
    note.classList.toggle("active", Number(note.dataset.staffIndex) === beat.staffIndex);
  });
  updateProgress(((index + 1) / parsed.beats.length) * 100);
}

function scoreCurrentBeat() {
  const beat = parsed.beats[currentIndex];
  const cell = document.querySelector(`.beat[data-index="${currentIndex}"]`);
  if (!beat || !cell) return;
  if (beat.isRest) return;
  if (!lastDetected) return;
  const ok = lastDetected.note.startsWith(beat.expected);
  beat.status = ok ? "good" : "bad";
  cell.classList.toggle("good", ok);
  cell.classList.toggle("bad", !ok);
  if (!ok && els.smartSlow.checked) {
    const nextTempo = Math.max(45, Number(els.tempoRange.value) - 4);
    els.tempoRange.value = nextTempo;
    els.tempoLabel.textContent = nextTempo;
  }
}

function updateProgress(percent) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  els.progressFill.style.width = `${value}%`;
  els.progressText.textContent = `${value}%`;
}

function toggleMetronome() {
  if (metronomeTimer) {
    window.clearInterval(metronomeTimer);
    metronomeTimer = null;
    els.metronomeBtn.textContent = "节拍器";
    return;
  }
  tickSound();
  metronomeTimer = window.setInterval(() => tickSound(), 60000 / Number(els.tempoRange.value));
  els.metronomeBtn.textContent = "停止节拍器";
}

async function startMic() {
  const ctx = ensureAudio();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  micSource = ctx.createMediaStreamSource(stream);
  micSource.connect(analyser);
  els.micStatus.textContent = "正在监听";
  detectPitchLoop();
}

function detectPitchLoop() {
  const buffer = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buffer);
  const freq = autoCorrelate(buffer, audioCtx.sampleRate);
  if (freq > 0) {
    const note = frequencyToNote(freq);
    const target = NOTE_FREQ[selectedString] || note.frequency;
    const cents = 1200 * Math.log2(freq / target);
    lastDetected = note;
    els.detectedNote.textContent = note.note;
    els.detectedFreq.textContent = `${Math.round(freq)} Hz`;
    els.needle.style.left = `${Math.max(0, Math.min(100, 50 + cents / 2))}%`;
  }
  animationId = requestAnimationFrame(detectPitchLoop);
}

function autoCorrelate(buffer, sampleRate) {
  let rms = 0;
  for (const value of buffer) rms += value * value;
  rms = Math.sqrt(rms / buffer.length);
  if (rms < 0.012) return -1;

  let bestOffset = -1;
  let bestCorrelation = 0;
  const maxOffset = Math.floor(sampleRate / 70);
  const minOffset = Math.floor(sampleRate / 500);
  for (let offset = minOffset; offset < maxOffset; offset += 1) {
    let correlation = 0;
    for (let i = 0; i < buffer.length - offset; i += 1) {
      correlation += 1 - Math.abs(buffer[i] - buffer[i + offset]);
    }
    correlation /= buffer.length - offset;
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestOffset = offset;
    }
  }
  return bestCorrelation > 0.88 ? sampleRate / bestOffset : -1;
}

function frequencyToNote(freq) {
  const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  const octave = Math.floor(midi / 12) - 1;
  const name = noteNames[((midi % 12) + 12) % 12];
  return { note: `${name}${octave}`, frequency: 440 * Math.pow(2, (midi - 69) / 12) };
}

els.scoreInput.addEventListener("input", updateFromInput);
els.tempoRange.addEventListener("input", () => {
  els.tempoLabel.textContent = els.tempoRange.value;
  if (metronomeTimer) {
    window.clearInterval(metronomeTimer);
    metronomeTimer = window.setInterval(() => tickSound(), 60000 / Number(els.tempoRange.value));
  }
});
els.playBtn.addEventListener("click", startPractice);
els.stopBtn.addEventListener("click", () => stopPractice(true));
els.metronomeBtn.addEventListener("click", toggleMetronome);
els.loadSampleBtn.addEventListener("click", () => {
  els.scoreInput.value = sampleScore;
  updateFromInput();
});
els.fileInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  els.scoreInput.value = await file.text();
  updateFromInput();
});
els.micBtn.addEventListener("click", () => {
  startMic().catch(() => {
    els.micStatus.textContent = "麦克风权限不可用";
  });
});
document.querySelectorAll("[data-string]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedString = button.dataset.string;
    document.querySelectorAll("[data-string]").forEach((item) => item.classList.toggle("primary", item === button));
  });
});

els.scoreInput.value = sampleScore;
updateFromInput();
