// Canvas composition in design pixels. All cues follow the voice manifest.
(async () => {
  const canvas = document.querySelector("canvas"),
    g = canvas.getContext("2d", { alpha: false });
  const ink = "#17302b",
    green = "#0d7a57",
    mint = "#e3efe8",
    red = "#d42a20",
    sun = "#ffcf4a",
    white = "#fff",
    soft = "#49675d",
    light = "#bcd3c8";
  const load = async (src) => {
    const im = new Image(900, 900);
    im.src = src;
    await im.decode();
    return im;
  };
  await Promise.all(
    Object.values(shots).map(async (s) => (s.img = await load(s.src))),
  );
  const pets = await Promise.all(
    roster.map(async (r) => {
      const svg = await (await fetch("/web/" + r[2])).text();
      return load(
        "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(
            svg.replace("<svg ", '<svg width="800" height="800" '),
          ),
      );
    }),
  );
  const clamp = (x) => Math.min(1, Math.max(0, x)),
    mix = (a, b, p) => a + (b - a) * p;
  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
  let T, t, n;
  const at = (i) => T - cues[i - 1].start,
    E = (s, d = 0.6) => ease((t - s) / d);
  function group(x, y, r, z, fn, alpha = 1) {
    g.save();
    g.translate(x, y);
    g.rotate(r);
    g.scale(z, z);
    g.globalAlpha *= alpha;
    fn();
    g.restore();
  }
  function box(x, y, w, h, c, r = 0, b = null, l = 2) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    if (c) {
      g.fillStyle = c;
      g.fill();
    }
    if (b) {
      g.strokeStyle = b;
      g.lineWidth = l;
      g.stroke();
    }
  }
  function dot(x, y, s, c) {
    box(x - s, y - s, s * 2, s * 2, c, s);
  }
  function txt(
    a,
    x,
    y,
    s,
    c = ink,
    align = "left",
    weight = 700,
    max = 1150,
    num = false,
  ) {
    g.fillStyle = c;
    g.font =
      weight +
      " " +
      s +
      'px "Avenir Next' +
      (num ? " Condensed" : "") +
      '",sans-serif';
    g.textAlign = align;
    g.textBaseline = "middle";
    g.fillText(a, x, y, max);
  }
  const mid = (a, x, y, s, c = ink, w = 700, m = 1150) =>
    txt(a, x, y, s, c, "center", w, m);
  const big = (a, x, y, s, c = ink, m = 1150) =>
    txt(a, x, y, s, c, "center", 800, m, true);
  function tag(a, x, y, w, c = sun) {
    box(x - w / 2, y - 21, w, 42, c, 22);
    mid(a, x, y + 1, 19, c === green ? white : ink, 750, w - 20);
  }
  function face(i, x, y, w, r = 0) {
    group(x, y, r + 0.032 * Math.sin(T * 2.5 + i), 1, () => {
      box(-w / 2 - 5, -w / 2 + 3, w + 10, w + 10, ink, w * 0.24);
      box(-w / 2 - 5, -w / 2 - 5, w + 10, w + 10, white, w * 0.24, ink, 2.5);
      box(-w / 2, -w / 2, w, w, mint, w * 0.22);
      g.clip();
      g.drawImage(pets[i], -w / 2, -w / 2, w, w);
    });
  }
  function cal(x, y, w, a, label = "days in care", c = red, r = 0) {
    group(x, y, r, w / 280, () => {
      for (let j = 2; j >= 0; j--)
        box(-140 + j * 5, -145 + j * 9, 280 - j * 10, 290, white, 15, ink, 4);
      box(-138, -143, 276, 41, c, [13, 13, 0, 0]);
      for (const k of [-65, 65]) dot(k, -123, 6, white);
      big(a, 0, 1, 172, c, 246);
      mid(label, 0, 102, 24, ink, 650, 258);
    });
  }
  function mark(x, y, w, p, h = 21) {
    group(x, y, -0.018, 1, () => box(0, 0, w * p, h, sun, 3));
  }
  function heading(a, b) {
    txt(a, 68, 121, 53, ink, "left", 800, 1120);
    if (b) txt(b, 70, 179, 26, soft, "left", 550);
  }
  function top() {
    const labels = [
      "THE WAIT",
      "THE MODEL",
      "CHECKOUT",
      "WEEKLY PAYOUT",
      "ADOPTION",
      "THE LEDGER",
      "COST & IMPACT",
    ];
    const k = [10, 15, 22, 24, 27, 31, 34].findIndex((i) => n < i);
    box(66, 34, 22, 23, white, 3, ink);
    box(66, 33, 22, 7, red, 2);
    txt("The Wait Bill", 100, 47, 22, ink, "left", 800);
    txt(
      "0" + (k + 1) + "    /    " + labels[k],
      1210,
      47,
      19,
      green,
      "right",
      750,
    );
  }
  function intro() {
    let p = ease(at(2) / 1.1),
      end = n === 34;
    if (end) p = 1;
    const color = end ? white : ink;
    mid("The Wait Bill", 640, 139, 112, color, 800);
    if (!end) mark(405, 245, 470, ease(T / 0.7), 25);
    mid(
      end
        ? "The longest waits, paid for first."
        : p > 0.5
          ? "Longest waits first"
          : "Who finds a home first?",
      640,
      239,
      37,
      end ? sun : ink,
      750,
      end ? 760 : 461,
    );
    const ids = [15, 13, 9, 4, 0];
    ids.forEach((id, i) => {
      let a = end ? 1 : ease((T + 0.33 - i * 0.12) / 0.55),
        j = mix(i, 4 - i, p);
      let y =
        405 +
        Math.sin(Math.PI * p) * (2 - i) * 85 +
        (1 - a) * 260 +
        Math.sin(T * 2 + i) * 5;
      group(
        164 + j * 238,
        y,
        0.035 * (j - 2),
        1 - 0.57 * Math.sin(Math.PI * p),
        () => {
          face(id, 0, 0, 168);
          mid(roster[id][0], 0, 124, 25, color);
          if (!end && Math.abs(p - 0.5) > 0.32)
            big(roster[id][1] + " days", 0, 166, 30, red);
        },
      );
    });
    if (end) {
      mid("zaymb.github.io/wait-bill/", 640, 606, 36, sun);
      mid("github.com/zaymb/wait-bill", 640, 656, 22, white, 500);
    }
  }
  function opening() {
    if (n < 3 || n === 34) return intro();
    if (n <= 5) {
      const a = at(3),
        p = ease((a - 0.45) / 1.4),
        q = ease(at(5) / 0.68);
      face(0, 237, 313, 301, -0.07);
      mid("Uncle Lim", 237, 526, 38);
      cal(
        623,
        319,
        310,
        Math.round(77 * p),
        "predicted days",
        red,
        0.045 * Math.sin(a * 2),
      );
      if (n === 4) {
        const v = E(1.8, 0.75);
        mark(491, 442, 263, v, 13);
      }
      mid("×", 839, 310, 66);
      mid("RM 3", 1040, 253, 87, ink, 800);
      mid("per day", 1040, 330, 32, soft);
      group(
        1040,
        445,
        0.04,
        0.8 + 0.2 * q,
        () => {
          box(-163, -57, 326, 114, sun, 12, ink, 3);
          big("RM " + Math.round(231 * q), 0, 2, 77);
        },
        q,
      );
      if (n < 5) tag("DAILY CARE", 1040, 444, 200);
    } else if (n <= 7) {
      heading(
        "Who waits longest?",
        "Predicted days in care   /   16 shelter animals",
      );
      const p = ease((at(7) + 0.1) / 1.1);
      for (let i = 0; i < 16; i++) {
        let h = roster[i][1] * 3.3 * ease((at(6) - i * 0.075) / 0.9),
          x = 96 + 72 * i;
        box(
          x - 26,
          516 - h,
          52,
          h,
          i === 15 ? green : i < 2 ? red : "#86b8a4",
          8,
        );
        big(roster[i][1], x, 490 - h, 28);
        face(i, x, 555, 49);
      }
      group(
        900,
        337,
        -0.045,
        0.8 + 0.2 * p,
        () => {
          box(-222, -107, 444, 214, white, 24, ink, 3);
          face(15, -112, 0, 150);
          mid("Kaya", 85, -51, 34);
          big("29 days", 85, 18, 57, green);
          mid("1 month old", 85, 69, 21, soft);
        },
        p,
      );
    } else {
      if (n === 9) {
        const [, , w, h] = shots.shelter.rects[0];
        shot("shelter", 640, 342, ((519 + 16 * E(0, 2)) * w) / h);
        return;
      }
      heading("The biggest bills come first.");
      [0, 1, 2].forEach((id, i) => {
        let a = ease((at(8) - 0.17 * i) / 0.67),
          y = 243 + 133 * i;
        group(
          640 + (1 - a) * 280,
          y,
          0,
          1,
          () => {
            box(-556, -55, 1112, 110, white, 20, ink, 2);

            big("0" + (i + 1), -492, 3, 38);
            face(id, -375, 0, 82);
            txt(roster[id][0], -291, 0, 38);
            big(roster[id][1] + " days", 109, 0, 47, red);
            big("RM " + roster[id][1] * 3, 419, 0, 52);
          },
          a,
        );
      });
    }
  }
  function model() {
    if (n === 10) {
      heading(
        "How long until adoption?",
        "Discrete-time hazard model   /   PetFinder.my",
      );
      big("≈15,000", 300, 340, 135, green);
      mid("animal profiles", 300, 449, 36);
      for (let i = 0; i < 5; i++) {
        let y = 230 + i * 70;
        let p = E(i * 0.48, 0.7);
        box(597, y, 600 * p, 57, i === 4 ? sun : white, 12);
        group(
          0,
          0,
          0,
          1,
          () => {
            txt(
              [
                "Same day",
                "1–7 days",
                "8–30 days",
                "31–90 days",
                "Still waiting at day 100",
              ][i],
              625,
              y + 30,
              26,
            );
            big("0" + (i + 1), 1142, y + 30, 32);
          },
          p,
        );
      }
    } else if (n === 11) {
      heading(
        "Five folds, grouped by rescuer",
        "Log loss   /   Lower is better",
      );
      [1.467, 1.391, 1.387, 1.359].forEach((v, i) => {
        let y = 258 + i * 87,
          x = 492 + (v - 1.34) * 4450,
          p = E(0.35 + i * 0.46, 0.75);
        if (i === 3) mark(60, y - 26, 1150, E(3, 0.65), 58);
        txt(
          [
            "Class prior",
            "Logistic regression",
            "Five-class trees",
            "Hazard model",
          ][i],
          78,
          y,
          30,
        );
        box(492, y - 2, 595, 4, light);
        dot(mix(492, x, p), y, 14, i === 3 ? green : ink);
        big(v.toFixed(3), 1162, y, 37);
      });
      mid("1.34", 492, 578, 19, soft);
      mid("1.47", 1071, 578, 19, soft);
    } else if (n === 12) {
      heading("Still waiting at day 100");
      const pts = [
        [0.071, 0.059],
        [0.148, 0.155],
        [0.246, 0.242],
        [0.347, 0.348],
        [0.449, 0.462],
        [0.546, 0.549],
        [0.644, 0.681],
        [0.737, 0.733],
        [0.827, 0.944],
      ];
      for (let k = 0; k <= 5; k++) {
        let y = 530 - 68 * k;
        box(137, y, 492, 2, light);
        txt(k * 20 + "%", 122, y, 18, soft, "right");
        mid(k * 20 + "%", 137 + 98.4 * k, 554, 18, soft);
      }
      txt("Observed", 136, 163, 21);
      mid("Predicted", 383, 590, 21);
      g.save();
      g.setLineDash([9, 8]);
      g.beginPath();
      g.moveTo(137, 530);
      g.lineTo(629, 190);
      g.strokeStyle = soft;
      g.lineWidth = 2;
      g.stroke();
      g.restore();
      pts.forEach(([a, b], i) => {
        let x = 137 + a * 492,
          y = 530 - b * 340,
          p = E(i * 0.34, 0.45);
        if (i) {
          let [c, d] = pts[i - 1];
          g.beginPath();
          g.moveTo(137 + c * 492, 530 - d * 340);
          g.lineTo(137 + mix(c, a, p) * 492, 530 - mix(d, b, p) * 340);
          g.strokeStyle = green;
          g.lineWidth = 5;
          g.stroke();
        }
        dot(x, y, 8 * p, green);
      });
      big("≈60%", 925, 310, 135, green);
      mark(737, 410, 378, E(2.5));
      mid("predicted and observed", 925, 404, 30);
      mid("Dashed line = perfect agreement", 925, 479, 22, soft, 500);
    } else if (n === 13) {
      heading("Who is still waiting at day 100?", "Grouped by predicted wait");
      [50, 24, 11].forEach((v, i) => {
        let y = 276 + i * 125,
          p = E(0.15 + i * 1.25, 0.9);
        txt(["Longest third", "Middle third", "Shortest third"][i], 73, y, 32);
        for (let j = 0; j < 100; j++)
          dot(
            398 + (j % 25) * 25,
            y - 34 + Math.floor(j / 25) * 23,
            9,
            j < v * p ? (i ? green : red) : "#c0d6cb",
          );
        big(v + "%", 1110, y, 61, i ? green : red);
      });
    } else {
      heading(
        "Each shelter has its own history",
        "Median bill error   /   One simulated year of listings",
      );
      let p = E(4.6, 1.25);
      [24, 17].forEach((v, i) => {
        let x = 340 + i * 590;
        let h = 10 * (i ? mix(24, v, p) : 24) * E(0.3, 0.9);
        box(x - 164, 514 - h, 328, h, i ? green : red, [18, 18, 0, 0]);
        big(Math.round(h / 10) + "%", x, 451, 85, white);
        mid(i ? "With shelter history" : "Model alone", x, 558, 31);
      });
      group(
        640,
        344,
        -0.06,
        1,
        () => tag("−7 percentage points", 0, 0, 253),
        p,
      );
    }
  }
  // Map live DOM rectangles into each shot before applying emphasis.
  function shot(key, cx, cy, w, index = 0, p = 0, click = false, row = false) {
    const { rects, img } = shots[key],
      [x, y, a, b] = rects[0],
      z = w / a;
    group(cx - w / 2, cy - (z * b) / 2, 0, z, () => {
      box(-1, 5, a + 2, b + 3, "#17302b28", 19);
      g.save();
      box(0, 0, a, b, white, 16);
      g.clip();
      g.drawImage(img, -x, -y, 1280, 720);
      g.restore();
      if (!index) return;
      let [l, h, d, f] = rects[index];
      l -= x;
      h -= y;
      if (row) {
        l = 24;
        d = a - 48;
      }
      if (click) {
        box(l - 4, h - 4, d + 8, f + 8, null, 24, sun, 5 * p);
        let m = l + d * 0.77 + 110 * (1 - p),
          v = h + f * 0.73 + 65 * (1 - p);
        group(
          m,
          v,
          -0.21,
          1,
          () => {
            if (p > 0.72) {
              let r = 18 + 30 * Math.sin(((p - 0.72) * Math.PI) / 0.28);
              box(-r, -r, 2 * r, 2 * r, null, r, sun, 4);
            }
            g.beginPath();
            g.moveTo(0, 0);
            g.lineTo(4, 32);
            g.lineTo(12, 24);
            g.lineTo(19, 37);
            g.lineTo(26, 33);
            g.lineTo(19, 20);
            g.lineTo(31, 19);
            g.closePath();
            g.fillStyle = white;
            g.fill();
            g.strokeStyle = ink;
            g.lineWidth = 2.5;
            g.stroke();
          },
          clamp(p * 3),
        );
      } else {
        g.globalCompositeOperation = "multiply";
        box(l - 4, h - 2, (d + 8) * p, f + 4, "#ffda64", 5);
      }
    });
  }
  function checkout() {
    if ((n === 15 && t < 1.51) || n === 20) {
      const paid = n === 20;
      const key = paid ? "limPaid" : "lim";
      const [, , width, height] = shots[key].rects[0];
      const size = Math.min(1144, ((paid ? 472 : 520) * width) / height);
      const cy = paid ? 363 : 337;
      shot(key, 640, cy, size, 1, E(0.1, 1.1), !paid);
      if (paid) {
        tag("60 DAYS HELD", 640, 98, 218);
        let [x, y, w, h] = shots.limPaid.rects[0],
          [l, v, d, f] = shots.limPaid.rects[2],
          z = size / w;
        box(
          640 - size / 2 + (l - x) * z,
          cy + (v - y - h / 2) * z,
          d * z,
          f * z,
          mint,
          8,
        );
        box(
          640 - size / 2 + (l - x) * z,
          cy + (v - y - h / 2) * z,
          ((d * z * 60) / 77) * E(0, 1.22),
          f * z,
          green,
          8,
        );
      }
    } else if (n <= 19) {
      const idx =
        n <= 16 ? 1 : n === 17 ? 2 : n === 18 ? (t < 2.85 ? 3 : 4) : 5;
      const a = at(15) - 1.51;
      shot(
        "limBill",
        893,
        332,
        Math.min(454, (524 * 440) / shots.limBill.rects[0][3]),
        idx,
        n < 17
          ? ease((a - 0.4) / 0.6)
          : E(n === 18 && idx === 4 ? 2.85 : 0, 0.68),
        n === 19,
        n !== 19,
      );
      face(0, 342, 194, 153, -0.075);
      mid("Uncle Lim", 342, 317, 36);
      if (n <= 17) {
        const p = ease(at(17) / 0.78);
        big("RM 90", 342 - 124 * p, 410, 78, green);
        group(
          0,
          0,
          0,
          1,
          () => {
            big("+", 342, 410, 46);
            big("RM 90", 466, 410, 78, green);
            mid("Sponsor", 466, 476, 24);
          },
          p,
        );
        mid("Your gift", 342 - 124 * p, 476, 24);
        tag(n === 17 ? "60 DAYS OF CARE" : "30 DAYS OF CARE", 342, 551, 251);
      } else {
        big("RM 91.35", 342, 415, 92);
        mid("RM 90 care  +  RM 1.35 fee", 342, 495, 28);
        tag(
          n === 19 ? "SIMULATION  /  NO CHARGE" : "DUITNOW QR   /   1.5%",
          342,
          558,
          335,
        );
      }
    } else if (n === 21) {
      if (t < 1.35 || t > 4.04) {
        heading("A second gift for Roti");
        shot(
          t < 1.35 ? "roti" : "rotiPaid",
          640,
          324,
          1120,
          t < 1.35 ? 1 : 3,
          t < 1.35 ? E(0, 1) : E(4.04, 0.5),
          t < 1.35,
        );
        if (t > 4.04)
          group(
            640,
            555,
            0,
            1,
            () => tag("30 DAYS HELD    /    RM 90", 0, 0, 342),
            E(4.04, 0.5),
          );
      } else {
        shot(
          "rotiBill",
          881,
          332,
          Math.min(488, (524 * 440) / shots.rotiBill.rects[0][3]),
          5,
          E(3.05, 0.78),
          true,
        );
        face(9, 335, 240, 205);
        big("30 days", 335, 431, 82);
        tag("NO SPONSOR MATCH", 335, 531, 281);
      }
    } else if (n === 22) {
      heading(
        "Two pets, one weekly payout",
        "Uncle Lim and Roti   /   RM 3 per pet per day",
      );
      // One click, then a visible settlement. The second week advances on the timeline.
      const week1 = E(1.27, 1.05),
        week2 = E(4.47, 1.26);
      const days = Math.round(7 * week1) + Math.round(7 * week2);
      for (let i = 0; i < 14; i++) {
        const x = 99 + 76 * i + (i >= 7 ? 90 : 0);
        const fill = i < days;
        box(x, 236, 64, 79, fill ? green : white, 10);
        big(i + 1, x + 32, 278, 36, fill ? white : ink);
      }
      for (let i = 0; i < 2; i++) {
        const x = 359 + 622 * i,
          complete = days >= 7 * (i + 1);
        if (complete) mark(x - 128, 366, 256, E(i ? 5.73 : 2.32, 0.45), 16);
        mid(
          "Week " + (i + 1) + (complete ? "   + RM 42" : ""),
          x,
          359,
          29,
          ink,
        );
      }
      if (t < 1.27) {
        shot("week0", 640, 498, 1140, 1, E(0.28, 0.93), true);
      } else {
        const second = t >= 4.47;
        const phase =
          E(second ? 5.6 : 2.19, 0.4) * (second ? 1 : 1 - E(4.15, 0.32));
        const y = 453 + 16 * (1 - phase);
        group(
          640,
          y,
          0,
          1,
          () => {
            face(0, -391, 0, 55);
            mid("Uncle Lim   RM 21", -216, 1, 27);
            mid("+", 0, 0, 38, green);
            face(9, 110, 0, 55);
            mid("Roti   RM 21", 251, 1, 27);
          },
          phase,
        );
        group(
          0,
          14 * (1 - phase),
          0,
          1,
          () => {
            shot(second ? "payout2" : "payout1", 640, 555, 1150);
          },
          phase,
        );
      }
    } else {
      heading(
        "Uncle Lim’s first two weeks",
        "60 days funded by the donor and sponsor",
      );
      const p = E(0.3, 2.05);
      for (let i = 0; i < 60; i++)
        box(
          85 + (i % 15) * 75,
          237 + Math.floor(i / 15) * 64,
          63,
          52,
          i < Math.round(14 * p) ? green : "#9dd6c0",
          8,
        );
      mid("14 days paid   ·   RM 42", 350, 548, 34, green);
      mid("46 days held   ·   RM 138", 932, 548, 34);
    }
  }
  function adoption() {
    if (n === 24 && t < 2.06) {
      heading("Roti goes home on day 14");
      shot("home", 640, 353, 1134, 1, E(0.24, 1.48), true);
      return;
    }
    const a = at(24) - 2.06,
      p = ease(at(25) / 1.25),
      q = ease(at(26) / 1.1);
    mid("16 unused days", 640, 119, 54, ink, 800);
    mid("30 days funded  −  14 days in care", 640, 176, 26, soft, 550);
    const leftX = mix(640, 339, p);
    face(9, leftX, 283, 126, -0.05);
    mid("Roti", leftX, 382, 29);
    group(
      946,
      283,
      0.025,
      0.85 + 0.15 * q,
      () => {
        face(0, 0, 0, 126);
        mid("Uncle Lim", 0, 99, 29);
      },
      q,
    );
    // Day 14 was already paid. Keep each remaining day identifiable through the transfer.
    for (let i = 0; i < 16; i++) {
      const grant = i < 14,
        b = grant ? ease((at(25) - i * 0.026) / 0.89) : q;
      const x = mix(130 + i * 68, grant ? 66 + i * 42 : 914 + (i - 14) * 64, b);
      const y = mix(466, 455, b) - Math.sin(b * Math.PI) * 15;
      group(
        x,
        y,
        0,
        grant ? 1 - 0.3 * b : 1,
        () => {
          box(-28, -34, 56, 68, white, 7, ink, 2);
          box(-27, -33, 54, 14, b > 0.5 ? green : red, [6, 6, 0, 0]);
          big(i + 15, 0, 8, 33);
        },
        ease((a - i * 0.035) / 0.3),
      );
    }
    group(
      640,
      552,
      0,
      1,
      () => tag("DAYS 15–30    /    RM 48", 0, 0, 310),
      1 - p,
    );
    group(
      339,
      550,
      0,
      1,
      () => {
        tag("14 DAYS    /    RM 42", 0, -10, 282);
        mid("Going-home grant", 0, 33, 23, green);
      },
      p,
    );
    group(
      946,
      550,
      0,
      1,
      () => {
        tag("2 DAYS    /    RM 6", 0, -10, 258);
        mid("Transferred to Uncle Lim", 0, 33, 23, green);
      },
      q,
    );
  }
  function ledger() {
    if (n === 27 || n === 28) {
      shot("log", 640, 336, 1150, n === 27 ? 1 : 2, E(0, 0.76));
      return;
    }
    heading("What sets the payout?");
    const rows = [
      ["01", "Prediction", "Sets the fundraising target"],
      ["02", "Fixed daily rate", "RM 3 per day in care"],
      ["03", "Adoption", "Ends weekly care payments"],
    ];
    rows.forEach(([k, l, r], i) => {
      const p = ease((at(29) - [0, 2.45, 5.02][i]) / 0.6),
        y = 239 + i * 133;
      group(
        640,
        y + (1 - p) * 24,
        0,
        1,
        () => {
          box(-565, -54, 1130, 108, i === 2 ? sun : white, 17);
          big(k, -495, 0, 39, green);
          txt(l, -415, 0, 32);
          txt(r, 518, 0, 30, ink, "right", 550);
        },
        p,
      );
    });
  }
  function impact() {
    if (n === 31) {
      heading("The model runs in your browser");
      box(87, 212, 1106, 328, white, 25, ink, 3);
      [red, sun, green].forEach((c, i) => dot(129 + i * 30, 245, 9, c));
      box(97, 272, 1086, 2, light);
      big("142 KB", 371, 379, 113, green);
      mid("First load · gzip", 371, 480, 29);
      big("0", 912, 379, 113);
      mid("Further server requests", 912, 480, 29);
      box(275, 239, 855 * E(0.1, 2), 12, green, 8);
    } else if (n === 32) {
      heading(
        "Serving 1,000 monthly users",
        "Three uncached visits each   /   0.425 GB transferred",
      );
      big("US$0", 325, 348, 144, green);
      mid("Free static hosting", 325, 465, 32);
      group(
        953,
        348,
        0,
        1,
        () => {
          big("US$0.06", 0, 0, 121);
          mid("At US$0.13 per GB", 0, 117, 32);
        },
        E(1.9, 0.8),
      );
      tag("ZERO INFERENCE COST", 640, 557, 290);
    } else {
      heading(
        "What could 1,000 visitors fund?",
        "Illustrative estimate   /   1 in 100 visitors gives",
      );
      for (let j = 0; j < 1000; j++) {
        let x = 84 + (j % 40) * 14,
          y = 243 + Math.floor(j / 40) * 13;
        dot(
          x,
          y,
          j % 100 === 0 ? 6 : 4,
          j % 100 === 0 && j / 100 < t * 5 ? green : light,
        );
      }
      big("10 gifts", 925, 277, 60);
      mark(695, 454, 471, E(3, 0.6), 32);
      big("≈ RM " + Math.round(440 * E(2.55, 1.3)), 926, 406, 113, green);
      mid("to shelters", 925, 527, 33);
    }
  }
  function subtitle() {
    const cue = cues[n - 1];
    if (t < 0 || t > cue.seconds + 0.06 || n === 34) return;
    let a = cue.line;
    if (a.length > 65) {
      let j = Math.floor(a.length / 2),
        k = a.lastIndexOf(" ", j),
        l = a.indexOf(" ", j);
      j = j - k < l - j ? k : l;
      const cut = (cue.seconds * j) / a.length;
      a = t < cut ? a.slice(0, j) : a.slice(j + 1);
    }
    g.font = '600 28px "Avenir Next",sans-serif';
    const w = Math.min(1200, g.measureText(a).width + 64);
    box(640 - w / 2, 621, w, 67, ink, 15);
    mid(a, 640, 656, 28, white, 600, w - 45);
  }
  window.render = (time) => {
    T = time;
    n = Math.max(1, cues.filter((c) => c.start <= time).length);
    t = at(n);
    g.setTransform(1.5, 0, 0, 1.5, 0, 0);
    box(0, 0, 1280, 720, n === 34 ? ink : mint);
    if (n > 2 && n < 34) top();
    if (n < 10 || n === 34) opening();
    else if (n < 15) model();
    else if (n < 24) checkout();
    else if (n < 27) adoption();
    else if (n < 31) ledger();
    else impact();
    subtitle();
    if (n !== 34) box(0, 714, (1280 * T) / cues[33].start, 6, green);
    for (const i of [3, 10, 15, 22, 24, 27, 31, 34]) {
      let p = at(i);
      if (Math.abs(p) < 0.34) {
        let x =
          p < 0 ? 1430 * ease((p + 0.34) / 0.34) : 1430 + 1450 * ease(p / 0.34);
        group(
          x,
          360,
          -0.1,
          1,
          () => {
            box(-1510, -500, 1490, 1000, sun);
            box(-1460, -500, 1390, 1000, green);
          },
          1,
        );
      }
    }
    return canvas.toDataURL("image/jpeg", 0.965).split(",")[1];
  };
  return true;
})();
