"use strict";
// Uruchamia app.js z minimalną atrapą DOM (stan początkowy elementów z index.html).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function start({ storageBroken = false } = {}) {
  const html = read("index.html");
  const elements = {};
  function element() {
    const listeners = {};
    return {
      scrolls: [],
      scrollIntoView(options) { this.scrolls.push(options.block); },
      hidden: false, textContent: "", innerHTML: "", value: "", checked: false,
      style: {},
      addEventListener: (type, fn) => { listeners[type] = fn; },
      emit: (type) => listeners[type]({ preventDefault() {}, target: {} }),
      replaceChildren() {}, appendChild() {}, append() {}, setAttribute() {}, focus() {},
      querySelector: () => element(),
      querySelectorAll: () => [],
    };
  }
  const byId = (id) => {
    if (!elements[id]) {
      const tag = html.match(new RegExp(`<[^>]*\\bid="${id}"[^>]*>`));
      if (!tag) return null;
      elements[id] = element();
      elements[id].hidden = /\shidden[\s>]/.test(tag[0]);
    }
    return elements[id];
  };

  const form = byId("config-form");
  for (const name of ["birthDate", "workStartDate", "retirementAge", "workStartTime", "workEndTime", "vacationDays"]) {
    form[name] = element();
  }
  form.querySelector = () => Object.assign(element(), { value: "M" });
  form.querySelectorAll = () => [1, 2, 3, 4, 5].map((d) => ({ value: String(d) }));

  const store = {};
  const context = {
    document: {
      getElementById: byId, createElement: element, createElementNS: element,
      createTextNode: (t) => t,
    },
    localStorage: {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { if (storageBroken) throw new Error("QuotaExceededError"); store[k] = v; },
      removeItem: (k) => { delete store[k]; },
    },
    location: { protocol: "file:" },
    navigator: { userAgent: "test" },
    setInterval: () => 1,
    clearInterval: () => {},
    Intl,
  };
  context.window = context;
  context.addEventListener = () => {};
  context.matchMedia = () => ({ matches: false });
  vm.createContext(context);
  vm.runInContext(read("calc.js"), context);
  vm.runInContext(read("app.js"), context);
  // Start bez zapisanych danych czyści formularz, więc wypełniamy go dopiero teraz.
  const values = {
    birthDate: "1990-05-10", workStartDate: "2012-10-01", retirementAge: "65",
    workStartTime: "09:00", workEndTime: "17:00", vacationDays: "26",
  };
  for (const [name, value] of Object.entries(values)) form[name].value = value;
  return byId;
}

test("nieudany zapis jest widoczny przy wynikach", () => {
  const $ = start({ storageBroken: true });
  $("config-form").emit("submit");
  assert.equal($("results").hidden, false);
  assert.equal($("save-warning").hidden, false);
  assert.deepEqual($("save-warning").scrolls, ["center"]);
});

test("udany zapis nie pokazuje ostrzeżenia", () => {
  const $ = start();
  $("config-form").emit("submit");
  assert.equal($("results").hidden, false);
  assert.equal($("save-warning").hidden, true);
  assert.deepEqual($("save-warning").scrolls, []);
});
