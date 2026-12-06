"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";

export type Ingredient = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  weight: string;
  weightUnit: "g" | "kg" | "mg" | "ml" | "l";
};

export const WEIGHT_UNITS = ["g", "kg", "mg", "ml", "l"] as const;

export function emptyIngredient(id = "first-ingredient"): Ingredient {
  return { id, name: "", quantity: "", unit: "", weight: "", weightUnit: "g" };
}

const measurement = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const inputStyle = "w-full min-w-0 rounded-lg border border-[#dedfd6] bg-[#fdfdf9] px-2.5 py-2 text-sm text-[#26362b] focus:border-[#55745b] focus:outline-none focus:ring-2 focus:ring-[#55745b]/25";
const labelStyle = "grid min-w-0 gap-1 text-xs font-medium text-[#4d5d50]";

function hasIngredientContent(row: Ingredient) {
  return Boolean(row.name.trim() || row.quantity || row.weight || row.unit.trim());
}

function formatIngredientAmount(ingredient: Ingredient) {
  const quantity = ingredient.quantity
    ? [measurement.format(Number(ingredient.quantity)), ingredient.unit].filter(Boolean).join(" ")
    : "";
  const weight = ingredient.weight
    ? [measurement.format(Number(ingredient.weight)), ingredient.weightUnit].filter(Boolean).join(" ")
    : "";
  return [quantity, weight].filter(Boolean).join(" · ");
}

function newIngredientId() {
  return crypto.getRandomValues(new Uint32Array(4)).join("-");
}

type EditorProps = {
  rows: Ingredient[];
  onChange: (rows: Ingredient[]) => void;
  previousIngredients?: string;
};

function cloneIngredients(rows: Ingredient[]) {
  return rows.map((row) => ({ ...row }));
}

export function IngredientEditor({ rows, onChange, previousIngredients }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [draft, setDraft] = useState<Ingredient[] | null>(null);
  const filled = rows.filter(hasIngredientContent);
  const editing = draft ?? [];

  useEffect(() => {
    setPortalReady(true);
  }, []);

  function update(id: string, changes: Partial<Ingredient>) {
    setDraft((current) => (current ?? []).map((row) => (row.id === id ? { ...row, ...changes } : row)));
  }

  function openEditor() {
    setDraft(cloneIngredients(rows.length ? rows : [emptyIngredient()]));
    dialog.current?.showModal();
  }

  function discardEditor() {
    setDraft(null);
    dialog.current?.close();
  }

  function commitEditor() {
    const next = (draft ?? []).length ? cloneIngredients(draft!) : [emptyIngredient()];
    onChange(next);
    setDraft(null);
    dialog.current?.close();
  }

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-semibold">Nguyên liệu theo công thức gốc</legend>
      <p className="text-xs text-[#5c695e]">Xem danh sách bên dưới. Thêm hoặc sửa trong hộp thoại.</p>
      {previousIngredients && (
        <div className="rounded-lg bg-[#f5f5ed] p-3 text-xs text-[#4d5d50]">
          <p className="font-semibold">Nguyên liệu đã ghi trước đây</p>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{previousIngredients}</p>
        </div>
      )}

      {filled.length > 0 ? (
        <ul className="grid divide-y divide-[#e8e9e0] rounded-lg border border-[#e8e9e0] bg-[#fbfcf6]">
          {filled.map((ingredient) => (
            <li key={ingredient.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2">
              <span className="wrap-anywhere font-medium">{ingredient.name || "Chưa đặt tên"}</span>
              <span className="wrap-anywhere text-[#4d5d50]">{formatIngredientAmount(ingredient) || "Chưa có số lượng"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-[#d7d8ce] bg-[#fbfcf6] px-3 py-4 text-sm text-[#5c695e]">
          Chưa có nguyên liệu nào.
        </p>
      )}

      <Button type="button" variant="outline" className="justify-self-start" onClick={openEditor}>
        {filled.length ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {filled.length ? "Thêm / sửa nguyên liệu" : "Thêm nguyên liệu"}
      </Button>

      {portalReady && createPortal(
        <dialog
          ref={dialog}
          aria-labelledby="ingredient-editor-title"
          onClose={() => setDraft(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault();
            }
          }}
          className="fixed inset-0 m-auto max-h-[min(40rem,calc(100dvh-2rem))] w-[min(40rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-[#e0e1d7] bg-[#fdfdf9] p-0 text-[#26362b] shadow-xl open:flex backdrop:bg-[#1b2a20]/45"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8e9e0] px-4 py-3 sm:px-5">
            <div>
              <h2 id="ingredient-editor-title" className="text-base font-semibold">Sửa nguyên liệu</h2>
              <p className="text-xs text-[#5c695e]">Nhập số lượng, khối lượng hoặc cả hai cho từng nguyên liệu.</p>
            </div>
            <Button type="button" variant="ghost" size="icon" className="size-9" aria-label="Đóng" onClick={discardEditor}>
              <X aria-hidden="true" />
            </Button>
          </header>

          <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto px-4 py-4 sm:px-5">
            {editing.map((row, index) => (
              <div key={row.id} role="group" aria-label={`Nguyên liệu ${index + 1}`} className="grid gap-2 rounded-xl border border-[#e8e9e0] bg-[#fbfcf6] p-3">
                <div className="flex items-end gap-2">
                  <label className={labelStyle + " flex-1"}>
                    Tên nguyên liệu
                    <input
                      className={inputStyle}
                      value={row.name}
                      maxLength={120}
                      placeholder="Ví dụ: Đùi gà"
                      onChange={(event) => update(row.id, { name: event.target.value })}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    aria-label={`Bỏ nguyên liệu ${index + 1}`}
                    onClick={() => setDraft(editing.length === 1 ? [emptyIngredient()] : editing.filter((item) => item.id !== row.id))}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                    <label className={labelStyle}>
                      Số lượng
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className={inputStyle}
                        placeholder="4"
                        value={row.quantity}
                        onChange={(event) => update(row.id, { quantity: event.target.value })}
                      />
                    </label>
                    <label className={labelStyle}>
                      Đơn vị đếm
                      <input
                        className={inputStyle}
                        placeholder="cái"
                        maxLength={30}
                        value={row.unit}
                        onChange={(event) => update(row.id, { unit: event.target.value })}
                      />
                    </label>
                  </div>
                  <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                    <label className={labelStyle}>
                      Khối lượng
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className={inputStyle}
                        placeholder="600"
                        value={row.weight}
                        onChange={(event) => update(row.id, { weight: event.target.value })}
                      />
                    </label>
                    <label className={labelStyle}>
                      Đơn vị cân
                      <select
                        className={inputStyle}
                        value={row.weightUnit}
                        onChange={(event) => update(row.id, { weightUnit: event.target.value as Ingredient["weightUnit"] })}
                      >
                        {WEIGHT_UNITS.map((unit) => (
                          <option key={unit} value={unit}>{unit}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => setDraft([...editing, emptyIngredient(newIngredientId())])}
            >
              <Plus aria-hidden="true" /> Thêm nguyên liệu
            </Button>
          </div>

          <footer className="flex shrink-0 justify-end border-t border-[#e8e9e0] px-4 py-3 sm:px-5">
            <Button type="button" className="h-10 bg-[#34513d] text-white hover:bg-[#2c4534]" onClick={commitEditor}>
              Xong
            </Button>
          </footer>
        </dialog>,
        document.body,
      )}
    </fieldset>
  );
}

export function formatScaledAmount(amount: string, unit: string, factor: number) {
  if (!amount) return "";
  const scaled = Number(amount) * factor;
  if (!Number.isFinite(scaled)) return "";
  return [measurement.format(Math.round(scaled)), unit].filter(Boolean).join(" ");
}

export function IngredientCalculator({
  ingredients,
  baseServings,
  people: controlledPeople,
  onPeopleChange,
  showPeopleControl = true,
}: {
  ingredients: Ingredient[];
  baseServings: number;
  people?: string;
  onPeopleChange?: (value: string) => void;
  showPeopleControl?: boolean;
}) {
  const [internalPeople, setInternalPeople] = useState(String(baseServings));
  const people = controlledPeople ?? internalPeople;
  const setPeople = onPeopleChange ?? setInternalPeople;
  const count = Number(people);
  const validCount = Number.isSafeInteger(count) && count > 0;
  const factor = count / baseServings;

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h4 className="font-semibold">Nguyên liệu</h4>
          <p className="text-xs text-[#5c695e]">Công thức gốc cho {baseServings} người</p>
        </div>
        {showPeopleControl && (
          <label className={labelStyle}>
            Số người ăn
            <input
              type="number"
              min="1"
              step="1"
              required
              aria-invalid={!validCount}
              className={inputStyle + " w-24"}
              value={people}
              onChange={(event) => setPeople(event.target.value)}
            />
          </label>
        )}
      </div>
      {validCount ? (
        <ul className="grid divide-y divide-[#e8e9e0] rounded-lg border border-[#e8e9e0] bg-[#fbfcf6]">
          {ingredients.map((ingredient) => (
            <li key={ingredient.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2">
              <span className="wrap-anywhere font-medium">{ingredient.name}</span>
              <span className="wrap-anywhere text-[#4d5d50]">
                {[
                  formatScaledAmount(ingredient.quantity, ingredient.unit, factor),
                  formatScaledAmount(ingredient.weight, ingredient.weightUnit, factor),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-xs text-[#5c695e]">Nhập số người ăn là số nguyên dương để tính nguyên liệu.</p>
      )}
    </section>
  );
}
