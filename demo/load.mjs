// Fills an empty installation with the records of a made-up company, through the API like a user.
// So the sample data obeys every rule of the application. It needs Node.js 24 and nothing else.
//
//   QUALITY_URL=http://localhost:8080 ADMIN_PASSWORD=... node demo/load.mjs
//
// DEMO_LANGUAGE=tr writes the same records with Turkish texts.

import { turkish } from "./turkish.mjs";

const url = process.env.QUALITY_URL ?? "http://localhost:8080";
const adminPassword = process.env.ADMIN_PASSWORD ?? "first-demo-password";
const password = "demo-quality-2027";
const inTurkish = process.env.DEMO_LANGUAGE === "tr";

/** What people write into the fields. Codes, units and the names of people are the same in every language. */
const texts = ["name", "title", "description", "reason", "note", "rootCause"];

/** For JSON.stringify: puts the texts of a request into the language that was asked for. */
function translate(key, value) {
  if (!inTurkish || !texts.includes(key) || typeof value !== "string")
    return value;
  if (!turkish[value]) throw new Error(`No Turkish text for "${value}"`);
  return turkish[value];
}

class Person {
  cookies = new Map();

  constructor(email) {
    this.email = email;
  }

  async send(method, path, body) {
    const response = await fetch(url + path, {
      method,
      headers: {
        Cookie: [...this.cookies]
          .map(([name, value]) => `${name}=${value}`)
          .join("; "),
        "X-XSRF-TOKEN": this.cookies.get("XSRF-TOKEN") ?? "",
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body, translate),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie);
      this.cookies.set(name, value);
    }
    const text = await response.text();
    const answer = text ? JSON.parse(text) : null;
    if (!response.ok)
      throw Object.assign(new Error(`${method} ${path}: ${text}`), {
        status: response.status,
      });
    return answer;
  }

  get = (path) => this.send("GET", path);
  post = (path, body = {}) => this.send("POST", path, body);
  put = (path, body) => this.send("PUT", path, body);

  /** @returns false if the password is wrong */
  async signIn(secret) {
    await this.get("/api/me").catch(() => {}); // brings the CSRF cookie
    try {
      this.me = await this.post("/api/session", {
        email: this.email,
        password: secret,
      });
      return true;
    } catch (error) {
      if (error.status === 401) return false;
      throw error;
    }
  }

  async replacePassword(temporary) {
    if (!(await this.signIn(temporary)))
      throw new Error(`Cannot sign in as ${this.email}`);
    await this.put("/api/me/password", {
      currentPassword: temporary,
      newPassword: password,
    });
  }
}

async function waitForServer() {
  for (let i = 0; i < 180; i++) {
    const answer = await fetch(`${url}/actuator/health`).catch(() => null);
    if (answer?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} does not answer`);
}

const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const two = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

await waitForServer();
const admin = new Person("admin@example.com");
if (await admin.signIn(password)) {
  const reader = new Person("engineer@example.com");
  // The last record tells whether an earlier run came to its end.
  const last =
    (await reader.signIn(password)) &&
    (await reader.get("/api/lots?q=26-1228")).items[0];
  if (last) {
    console.log("The sample data is already there.");
    process.exit(0);
  }
  console.error(
    "An earlier run stopped halfway. Start again with an empty database.",
  );
  process.exit(1);
}
await admin.replacePassword(adminPassword);

async function hire(email, fullName, role) {
  const created = await admin.post("/api/users", { email, fullName, role });
  const person = new Person(email);
  await person.replacePassword(created.temporaryPassword);
  return person;
}
const operator = await hire("operator@example.com", "Olga Fabbri", "OPERATOR");
const engineer = await hire("engineer@example.com", "Enzo Greco", "ENGINEER");
const manager = await hire("manager@example.com", "Marta Villa", "MANAGER");
const secondManager = await hire(
  "manager2@example.com",
  "Paolo Neri",
  "MANAGER",
);

const size = (name, lowerLimit, upperLimit, unit, sampleSize) => ({
  name,
  kind: "NUMERIC",
  unit,
  lowerLimit,
  upperLimit,
  sampleSize,
});
const look = (name, sampleSize) => ({ name, kind: "ATTRIBUTE", sampleSize });

async function product(code, name, characteristics) {
  const created = await engineer.post("/api/products", { code, name });
  const draft = await engineer.post(`/api/products/${created.id}/plans`);
  const plan = await engineer.put(`/api/plans/${draft.id}`, {
    characteristics,
    version: draft.version,
  });
  await manager.post(`/api/plans/${plan.id}/release`, {
    version: plan.version,
  });
  return created;
}
const shaft = await product("SH-2040", "Drive shaft 20 mm", [
  size("Outer diameter", 19.98, 20.02, "mm", 5),
  size("Length", 149.8, 150.2, "mm", 3),
  size("Roughness Ra", null, 0.8, "µm", 3),
  look("Free of scratches", 3),
]);
const flange = await product("FL-0815", "Flange DN 80", [
  size("Bore diameter", 88.9, 89.1, "mm", 4),
  size("Flatness", null, 0.05, "mm", 2),
  look("Bolt holes complete", 2),
]);
const bushing = await product("BU-0310", "Bushing 30 x 10", [
  size("Inner diameter", 10, 10.015, "mm", 5),
  size("Hardness", 58, null, "HRC", 2),
]);
const housing = await engineer.post("/api/products", {
  code: "HO-1100",
  name: "Pump housing, sample part",
});
await engineer.post(`/api/products/${housing.id}/plans`);

const defects = {};
for (const [code, name] of [
  ["DIM", "Out of tolerance"],
  ["SUR", "Surface damage"],
  ["INC", "Operation missing"],
  ["MAT", "Wrong hardness"],
  ["MIX", "Mixed parts"],
]) {
  defects[code] = (await engineer.post("/api/defect-types", { code, name })).id;
}

// The same "random" values every time.
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const round = (value, step) =>
  Number((Math.round(value / step) * step).toFixed(4));

/** Values inside the limits, except for the ones listed in "wrong" as [characteristic, sample, value]. */
function measure(plan, wrong = []) {
  return plan.characteristics.flatMap((c, line) =>
    Array.from({ length: c.sampleSize }, (_, i) => {
      const bad = wrong.find(
        ([badLine, sample]) => badLine === line && sample === i + 1,
      );
      const value = { characteristicId: c.id, sampleNo: i + 1 };
      if (c.kind === "ATTRIBUTE") return { ...value, attributeOk: !bad };
      const low = c.lowerLimit ?? c.upperLimit * 0.5;
      const high = c.upperLimit ?? c.lowerLimit * 1.08;
      const step = high - low < 0.1 ? 0.001 : high - low < 1 ? 0.01 : 0.1;
      const inside = round(low + (0.2 + 0.6 * random()) * (high - low), step);
      return { ...value, numericValue: bad ? bad[2] : inside };
    }),
  );
}

const newLot = (number, item, quantity, producedOn) =>
  operator.post("/api/lots", {
    lotNumber: number,
    productId: item.id,
    quantity,
    producedOn: day(producedOn),
  });

async function inspect(lot, wrong, nonconformity = null) {
  const started = await operator.post(`/api/lots/${lot.id}/inspections`);
  const path = `/api/inspections/${started.summary.id}`;
  const saved = await operator.put(`${path}/measurements`, {
    measurements: measure(started.plan, wrong),
    version: started.summary.version,
  });
  const done = await operator.post(`${path}/complete`, {
    nonconformity,
    version: saved.summary.version,
  });
  return (
    done.summary.nonconformityId &&
    engineer.get(`/api/nonconformities/${done.summary.nonconformityId}`)
  );
}

async function release(lot, note = null) {
  const { version } = await engineer.get(`/api/lots/${lot.id}`);
  await engineer.post(`/api/lots/${lot.id}/release`, { note, version });
}

const step = (person, nonconformity, name, body) =>
  person.post(`/api/nonconformities/${nonconformity.id}/${name}`, {
    ...body,
    version: nonconformity.version,
  });
const finding = (type, severity, quantityAffected, description) => ({
  defectTypeId: defects[type],
  severity,
  quantityAffected,
  description,
});

// The months before, so that the lists and reports have something to show. The numbers grow with the days.
const earlier = (offset) =>
  `26-${String(Math.round(1187 + (offset + 24) * 2.2)).padStart(4, "0")}`;
/** What happened to the lot of each day. */
const past = [];
for (const [item, quantity, ...days] of [
  [shaft, 240, -172, -150, -139, -117, -97, -88, -73, -57, -43, -32],
  [flange, 60, -160, -108, -80, -51],
  [bushing, 800, -145, -103, -64, -37],
]) {
  for (const producedOn of days) {
    past.push([
      producedOn,
      async () => {
        const lot = await newLot(
          earlier(producedOn),
          item,
          quantity,
          producedOn,
        );
        await inspect(lot);
        await release(lot);
      },
    ]);
  }
}
for (const [item, quantity, producedOn, wrong, report, reason, done] of [
  [
    shaft,
    240,
    -167,
    [[0, 3, 20.029]],
    finding("DIM", "MAJOR", 24, "Outer diameter too large on one of five."),
    "There is enough material left to grind to size.",
    "24 parts ground to size and measured.",
  ],
  [
    flange,
    60,
    -155,
    [[2, 1]],
    finding("INC", "MAJOR", 8, "Two of eight bolt holes are not drilled."),
    "The holes can still be drilled.",
    "Holes drilled on 8 parts and checked with the template.",
  ],
  [
    shaft,
    240,
    -128,
    [[3, 2]],
    finding("SUR", "MINOR", 15, "Scratches on one of three samples."),
    "The scratches are shallow and can be polished.",
    "15 parts polished.",
  ],
  [
    bushing,
    800,
    -112,
    [[0, 4, 9.996]],
    finding("DIM", "MAJOR", 90, "Inner diameter too small on one of five."),
    "The bore can be honed to size.",
    "90 parts honed and measured.",
  ],
  [
    flange,
    60,
    -94,
    [[1, 1, 0.071]],
    finding("DIM", "MAJOR", 10, "Flatness 0.071 mm. At most 0.05 mm."),
    "The face can be turned again.",
    "10 parts turned and measured.",
  ],
  [
    shaft,
    240,
    -68,
    [[2, 1, 1.1]],
    finding("SUR", "MINOR", 30, "Roughness Ra 1.1 µm on one of three."),
    "One more pass on the grinding machine is enough.",
    "30 parts ground again.",
  ],
]) {
  past.push([
    producedOn,
    async () => {
      const lot = await newLot(earlier(producedOn), item, quantity, producedOn);
      let found = await inspect(lot, wrong, report);
      found = await step(engineer, found, "disposition", {
        disposition: "REWORK",
        reason,
      });
      await step(engineer, found, "close", { note: done });
      await inspect(lot);
      await release(lot, "Rework checked.");
    },
  ]);
}
past.push([-46, scrapSoftLot]);
past.sort(([a], [b]) => a - b);
for (const [, happen] of past) await happen();

async function scrapSoftLot() {
  const soft = await newLot(earlier(-46), bushing, 800, -46);
  let tooSoft = await inspect(
    soft,
    [
      [1, 1, 51.2],
      [1, 2, 50.8],
    ],
    finding("MAT", "CRITICAL", 800, "Both samples are far too soft."),
  );
  tooSoft = await step(engineer, tooSoft, "disposition", {
    disposition: "SCRAP",
    reason: "The parts were never hardened, and the material is not known.",
  });
  await step(engineer, tooSoft, "close", { note: "All 800 parts scrapped." });
  await engineer.post(`/api/lots/${soft.id}/reject`, {
    note: "Not hardened.",
    version: (await engineer.get(`/api/lots/${soft.id}`)).version,
  });
}

// Good lots.
for (const [number, item, quantity, producedOn] of [
  ["26-1187", shaft, 240, -24],
  ["26-1190", flange, 60, -23],
  ["26-1194", bushing, 800, -20],
  ["26-1201", shaft, 240, -17],
  ["26-1206", bushing, 800, -13],
]) {
  const lot = await newLot(number, item, quantity, producedOn);
  await inspect(lot);
  await release(lot);
}

// Reworked, inspected again and released. The defect came back, so its cause is looked for.
const reworked = await newLot("26-1210", shaft, 240, -11);
let first = await inspect(
  reworked,
  [
    [0, 2, 20.034],
    [0, 4, 20.028],
  ],
  finding(
    "DIM",
    "MAJOR",
    36,
    "Outer diameter too large on two of five samples. The parts can be ground again.",
  ),
);
first = await step(engineer, first, "disposition", {
  disposition: "REWORK",
  reason: "There is enough material left to grind to size.",
});
first = await step(engineer, first, "corrective-action", {
  title: "Shaft diameter drifts upwards",
  ownerId: engineer.me.id,
});
await step(engineer, first, "close", {
  note: "36 parts ground to 20.00 mm and measured one by one.",
});
await inspect(reworked);
await release(reworked, "Rework checked.");

const again = await newLot("26-1218", shaft, 240, -6);
let second = await inspect(
  again,
  [[0, 5, 20.026]],
  finding(
    "DIM",
    "MAJOR",
    20,
    "Outer diameter too large again, on the last parts of the shift.",
  ),
);
second = await engineer.put(
  `/api/nonconformities/${second.id}/corrective-action`,
  {
    correctiveActionId: first.correctiveActionId,
    version: second.version,
  },
);
await step(engineer, second, "disposition", {
  disposition: "REWORK",
  reason: "Same finding as in lot 26-1210.",
});

let action = await engineer.get(
  `/api/corrective-actions/${first.correctiveActionId}`,
);
const change = (person, method, name, body) =>
  person.send(method, `/api/corrective-actions/${action.id}/${name}`, {
    ...body,
    version: action.version,
  });
action = await change(engineer, "PUT", "root-cause", {
  rootCause:
    "The grinding wheel is dressed after 400 parts. From about 350 parts on it is worn, and the diameter grows.\nThe interval was set for the old wheel type and never checked for the new one.",
});
action = await change(engineer, "POST", "tasks", {
  description:
    "Dress the grinding wheel after 250 parts and write it into the work instruction",
  assigneeId: operator.me.id,
  dueOn: day(5),
});
action = await change(engineer, "POST", "tasks", {
  description: "Measure one shaft every 50 parts for two weeks",
  assigneeId: operator.me.id,
  dueOn: day(14),
});
action = await change(engineer, "POST", "tasks", {
  description: "Ask the supplier how long the new wheel stays sharp",
  assigneeId: manager.me.id,
  dueOn: day(7),
});
await operator.post(`/api/tasks/${action.tasks[0].id}/complete`, {
  note: "Instruction updated and explained to both shifts.",
});

// Used as it is, with the approval of a manager.
const cosmetic = await newLot("26-1212", flange, 60, -9);
let scratch = await inspect(
  cosmetic,
  [[1, 2, 0.056]],
  finding(
    "DIM",
    "MINOR",
    4,
    "Flatness 0.056 mm instead of 0.05 mm on one of two samples.",
  ),
);
scratch = await step(engineer, scratch, "disposition", {
  disposition: "USE_AS_IS",
  reason: "The gasket evens out up to 0.1 mm, so the flange still seals.",
});
scratch = await step(manager, scratch, "approval", { approved: true });
await step(engineer, scratch, "close", {
  note: "Deviation written on the delivery note.",
});
await release(cosmetic);

// Waiting for a manager who did not decide it.
const waiting = await newLot("26-1221", bushing, 800, -4);
const hard = await inspect(
  waiting,
  [[1, 1, 57.4]],
  finding(
    "MAT",
    "MAJOR",
    800,
    "Hardness 57.4 HRC on one of two samples. At least 58 HRC are required.",
  ),
);
await step(manager, hard, "disposition", {
  disposition: "USE_AS_IS",
  reason: "These bushings are for the low-load version, which needs 55 HRC.",
});

// Scrapped and rejected.
const scrapped = await newLot("26-1214", bushing, 120, -8);
let mixed = await operator.post("/api/nonconformities", {
  lotId: scrapped.id,
  report: finding(
    "MIX",
    "CRITICAL",
    120,
    "Bushings of two materials in one box. They cannot be told apart by eye.",
  ),
});
mixed = await step(engineer, mixed, "disposition", {
  disposition: "SCRAP",
  reason: "Sorting by hardness costs more than new parts.",
});
await step(engineer, mixed, "close", {
  note: "All 120 parts scrapped, box marked and emptied.",
});
await engineer.post(`/api/lots/${scrapped.id}/reject`, {
  note: "Material mixed up.",
  version: (await engineer.get(`/api/lots/${scrapped.id}`)).version,
});

// A decision is still needed.
const damaged = await newLot("26-1224", shaft, 240, -2);
await inspect(
  damaged,
  [[3, 1]],
  finding(
    "SUR",
    "MINOR",
    12,
    "Scratches along the shaft on one of three samples, probably from the transport box.",
  ),
);

// Just produced, and one inspection that is half done.
await newLot("26-1225", bushing, 800, -2);
await newLot("26-1226", shaft, 240, -1);
await newLot("26-1227", flange, 60, -1);
await newLot("26-1229", bushing, 800, 0);
const running = await newLot("26-1228", shaft, 240, 0);
const half = await operator.post(`/api/lots/${running.id}/inspections`);
await operator.put(`/api/inspections/${half.summary.id}/measurements`, {
  measurements: measure(half.plan).slice(0, 6),
  version: half.summary.version,
});

console.log(
  `The sample data is ready. Every account has the password ${password}:`,
);
for (const person of [operator, engineer, manager, secondManager, admin])
  console.log(`  ${person.email}`);
