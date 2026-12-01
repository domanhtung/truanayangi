"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, X } from "lucide-react";
import type { JSONContent } from "@tiptap/react";

import { Button } from "@/components/ui/button";
import { formatScaledAmount, type Ingredient } from "@/app/ingredients";
import type { InstructionsEditorHandle } from "@/app/instructions-editor";
import type {
  InstructionsContent,
  SemiFinishedIngredientAmount,
  SemiFinishedProduct,
} from "@/lib/dish-types";

const InstructionsEditor = dynamic(
  () => import("@/app/instructions-editor").then((module) => module.InstructionsEditor),
  {
    ssr: false,
    loading: () => <p className="min-h-28 text-xs text-[#5c695e]" role="status">Đang tải trình chỉnh sửa…</p>,
  },
);

const InstructionsPreview = dynamic(
  () => import("@/app/instructions-editor").then((module) => module.InstructionsPreview),
  { ssr: false },
);

export type SemiFinishedItem = SemiFinishedProduct;

export function emptySemiFinished(id = "first-semi-finished"): SemiFinishedItem {
  return { id, name: "", ingredientIds: [], ingredientAmounts: {}, instructions: "" };
}

const measurement = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const inputStyle = "w-full min-w-0 rounded-lg border border-[#dedfd6] bg-[#fdfdf9] px-2.5 py-2 text-sm text-[#26362b] focus:border-[#55745b] focus:outline-none focus:ring-2 focus:ring-[#55745b]/25";
const labelStyle = "grid min-w-0 gap-1 text-xs font-medium text-[#4d5d50]";

function newId() {
  return crypto.getRandomValues(new Uint32Array(4)).join("-");
}

function emptyAmount(): SemiFinishedIngredientAmount {
  return { quantity: "", weight: "" };
}

function amountsMap(item: SemiFinishedItem): Record<string, SemiFinishedIngredientAmount> {
  const amounts = { ...(item.ingredientAmounts ?? {}) };
  for (const id of item.ingredientIds) {
    if (!amounts[id]) amounts[id] = emptyAmount();
  }
  return amounts;
}

function cloneItems(items: SemiFinishedItem[]) {
  return items.map((item) => ({
    ...item,
    ingredientIds: [...item.ingredientIds],
    ingredientAmounts: structuredClone(amountsMap(item)),
    instructions: typeof item.instructions === "string"
      ? item.instructions
      : structuredClone(item.instructions),
  }));
}

export function instructionsHaveText(content: InstructionsContent) {
  if (typeof content === "string") return Boolean(content.trim());
  const visit = (node: JSONContent | undefined): boolean => {
    if (!node) return false;
    if (node.type === "text" && node.text?.trim()) return true;
    return Array.isArray(node.content) ? node.content.some(visit) : false;
  };
  return visit(content as JSONContent);
}

function hasItemContent(item: SemiFinishedItem) {
  return Boolean(item.name.trim() || item.ingredientIds.length || instructionsHaveText(item.instructions));
}

function ingredientLabel(ingredient: Ingredient) {
  return ingredient.name.trim() || "Chưa đặt tên";
}

function formatUseAmount(
  amount: SemiFinishedIngredientAmount | undefined,
  ingredient: Ingredient,
  factor = 1,
) {
  if (!amount) return "";
  return [
    formatScaledAmount(amount.quantity, ingredient.unit, factor),
    formatScaledAmount(amount.weight, ingredient.weightUnit, factor),
  ]
    .filter(Boolean)
    .join(" · ");
}

function summarizeIngredients(item: SemiFinishedItem, ingredients: Ingredient[], factor = 1) {
  const amounts = amountsMap(item);
  const parts = item.ingredientIds
    .map((id) => {
      const ingredient = ingredients.find((row) => row.id === id);
      if (!ingredient) return null;
      const used = formatUseAmount(amounts[id], ingredient, factor);
      return used ? `${ingredientLabel(ingredient)} (${used})` : ingredientLabel(ingredient);
    })
    .filter((part): part is string => Boolean(part));
  if (!parts.length) return "Chưa chọn nguyên liệu";
  return parts.join(", ");
}

function parsePositiveAmount(value: string) {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return NaN;
  return number;
}

/** Returns an error message when semi-finished amounts are missing or exceed parent ingredients. */
export function validateSemiFinishedAmounts(
  items: SemiFinishedItem[],
  ingredients: Ingredient[],
): string | null {
  const byId = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));

  for (const item of items) {
    const amounts = amountsMap(item);
    for (const ingredientId of item.ingredientIds) {
      const parent = byId.get(ingredientId);
      if (!parent) continue;
      const amount = amounts[ingredientId] ?? emptyAmount();
      const quantity = parsePositiveAmount(amount.quantity);
      const weight = parsePositiveAmount(amount.weight);

      if (quantity === null && weight === null) {
        return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: hãy nhập số lượng hoặc khối lượng cho “${ingredientLabel(parent)}”.`;
      }
      if (Number.isNaN(quantity) || Number.isNaN(weight)) {
        return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: số lượng của “${ingredientLabel(parent)}” phải lớn hơn 0.`;
      }

      if (quantity !== null) {
        if (!parent.quantity) {
          return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: “${ingredientLabel(parent)}” chưa có số lượng ở phần nguyên liệu.`;
        }
        const maxQuantity = Number(parent.quantity);
        if (!Number.isFinite(maxQuantity) || quantity > maxQuantity) {
          return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: số lượng “${ingredientLabel(parent)}” không được vượt quá ${measurement.format(maxQuantity)}${parent.unit ? ` ${parent.unit}` : ""} đã khai báo.`;
        }
      }

      if (weight !== null) {
        if (!parent.weight) {
          return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: “${ingredientLabel(parent)}” chưa có khối lượng ở phần nguyên liệu.`;
        }
        const maxWeight = Number(parent.weight);
        if (!Number.isFinite(maxWeight) || weight > maxWeight) {
          return `Bán thành phẩm “${item.name.trim() || "Chưa đặt tên"}”: khối lượng “${ingredientLabel(parent)}” không được vượt quá ${measurement.format(maxWeight)} ${parent.weightUnit} đã khai báo.`;
        }
      }
    }
  }

  return null;
}

type EditorProps = {
  items: SemiFinishedItem[];
  onChange: (items: SemiFinishedItem[]) => void;
  ingredients: Ingredient[];
};

export function SemiFinishedEditor({ items, onChange, ingredients }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const editorRefs = useRef(new Map<string, InstructionsEditorHandle>());
  const [portalReady, setPortalReady] = useState(false);
  const [draft, setDraft] = useState<SemiFinishedItem[] | null>(null);
  const [previewItem, setPreviewItem] = useState<SemiFinishedItem | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const filled = items.filter(hasItemContent);
  const editing = draft ?? [];
  const selectableIngredients = ingredients.filter((ingredient) => ingredient.name.trim());

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const element = previewDialog.current;
    if (!element) return;
    if (previewItem && !element.open) element.showModal();
    if (!previewItem && element.open) element.close();
  }, [previewItem]);

  function update(id: string, changes: Partial<SemiFinishedItem>) {
    setDraft((current) => (current ?? []).map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  function toggleIngredient(itemId: string, ingredientId: string, checked: boolean) {
    setDraft((current) =>
      (current ?? []).map((item) => {
        if (item.id !== itemId) return item;
        const ingredientIds = checked
          ? [...new Set([...item.ingredientIds, ingredientId])]
          : item.ingredientIds.filter((id) => id !== ingredientId);
        const ingredientAmounts = { ...amountsMap(item) };
        if (checked) {
          const parent = ingredients.find((row) => row.id === ingredientId);
          ingredientAmounts[ingredientId] = {
            quantity: parent?.quantity ? (ingredientAmounts[ingredientId]?.quantity ?? "") : "",
            weight: parent?.weight ? (ingredientAmounts[ingredientId]?.weight ?? "") : "",
          };
        } else {
          delete ingredientAmounts[ingredientId];
        }
        return { ...item, ingredientIds, ingredientAmounts };
      }),
    );
  }

  function updateAmount(
    itemId: string,
    ingredientId: string,
    field: keyof SemiFinishedIngredientAmount,
    value: string,
  ) {
    setDraft((current) =>
      (current ?? []).map((item) => {
        if (item.id !== itemId) return item;
        const ingredientAmounts = amountsMap(item);
        ingredientAmounts[ingredientId] = {
          ...(ingredientAmounts[ingredientId] ?? emptyAmount()),
          [field]: value,
        };
        return { ...item, ingredientAmounts };
      }),
    );
  }

  function openEditor() {
    editorRefs.current.clear();
    setEditorError(null);
    setDraft(cloneItems(items.length ? items : [emptySemiFinished()]));
    dialog.current?.showModal();
  }

  function discardEditor() {
    editorRefs.current.clear();
    setEditorError(null);
    setDraft(null);
    dialog.current?.close();
  }

  function commitEditor() {
    const next = (draft ?? [])
      .map((item) => {
        const read = editorRefs.current.get(item.id)?.read();
        const ingredientAmounts = amountsMap(item);
        for (const id of Object.keys(ingredientAmounts)) {
          if (!item.ingredientIds.includes(id)) {
            delete ingredientAmounts[id];
            continue;
          }
          const parent = ingredients.find((row) => row.id === id);
          ingredientAmounts[id] = {
            quantity: parent?.quantity ? ingredientAmounts[id].quantity : "",
            weight: parent?.weight ? ingredientAmounts[id].weight : "",
          };
        }
        return {
          ...item,
          ingredientAmounts,
          instructions: read?.document ?? item.instructions,
        };
      })
      .filter(hasItemContent);

    const amountError = validateSemiFinishedAmounts(next, ingredients);
    if (amountError) {
      setEditorError(amountError);
      return;
    }

    onChange(next.length ? cloneItems(next) : []);
    editorRefs.current.clear();
    setEditorError(null);
    setDraft(null);
    dialog.current?.close();
  }

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-semibold">Bán thành phẩm</legend>
      <p className="text-xs text-[#5c695e]">
        Phần chuẩn bị trước khi hoàn thiện món, ví dụ nước chấm từ nước mắm, tỏi, ớt.
      </p>

      {filled.length > 0 ? (
        <ul className="grid divide-y divide-[#e8e9e0] rounded-lg border border-[#e8e9e0] bg-[#fbfcf6]">
          {filled.map((item) => (
            <li key={item.id} className="grid gap-1 px-3 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="wrap-anywhere font-medium">{item.name.trim() || "Chưa đặt tên"}</span>
                {instructionsHaveText(item.instructions) && (
                  <button
                    type="button"
                    className="cursor-pointer text-xs text-[#34513d] underline underline-offset-2 hover:text-[#294b37]"
                    onClick={() => setPreviewItem(item)}
                  >
                    xem cách làm
                  </button>
                )}
              </div>
              <p className="wrap-anywhere text-xs text-[#5c695e]">{summarizeIngredients(item, ingredients)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-[#d7d8ce] bg-[#fbfcf6] px-3 py-4 text-sm text-[#5c695e]">
          Chưa có bán thành phẩm nào.
        </p>
      )}

      <Button type="button" variant="outline" className="justify-self-start" onClick={openEditor}>
        {filled.length ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {filled.length ? "Thêm / sửa bán thành phẩm" : "Thêm bán thành phẩm"}
      </Button>

      {portalReady && createPortal(
        <>
          <dialog
            ref={dialog}
            aria-labelledby="semi-finished-editor-title"
            onClose={() => {
              editorRefs.current.clear();
              setEditorError(null);
              setDraft(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
                event.preventDefault();
              }
            }}
            className="fixed inset-0 m-auto max-h-[min(44rem,calc(100dvh-2rem))] w-[min(42rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-[#e0e1d7] bg-[#fdfdf9] p-0 text-[#26362b] shadow-xl open:flex backdrop:bg-[#1b2a20]/45"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8e9e0] px-4 py-3 sm:px-5">
              <div>
                <h2 id="semi-finished-editor-title" className="text-base font-semibold">Sửa bán thành phẩm</h2>
                <p className="text-xs text-[#5c695e]">Chọn nguyên liệu, nhập số lượng dùng và ghi cách làm riêng.</p>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-9" aria-label="Đóng" onClick={discardEditor}>
                <X aria-hidden="true" />
              </Button>
            </header>

            <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto px-4 py-4 sm:px-5">
              {!selectableIngredients.length && (
                <p role="status" className="rounded-lg border border-[#e8e9e0] bg-[#f5f5ed] px-3 py-2 text-xs text-[#5c695e]">
                  Hãy thêm nguyên liệu có tên trước, rồi quay lại chọn cho bán thành phẩm.
                </p>
              )}

              {editing.map((item, index) => (
                <div key={item.id} role="group" aria-label={`Bán thành phẩm ${index + 1}`} className="grid gap-3 rounded-xl border border-[#e8e9e0] bg-[#fbfcf6] p-3">
                  <div className="flex items-end gap-2">
                    <label className={labelStyle + " flex-1"}>
                      Tên bán thành phẩm
                      <input
                        className={inputStyle}
                        value={item.name}
                        maxLength={120}
                        placeholder="Ví dụ: Nước chấm"
                        onChange={(event) => update(item.id, { name: event.target.value })}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      aria-label={`Bỏ bán thành phẩm ${index + 1}`}
                      onClick={() => {
                        editorRefs.current.delete(item.id);
                        setDraft(editing.length === 1 ? [emptySemiFinished()] : editing.filter((row) => row.id !== item.id));
                      }}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>

                  <fieldset className="grid gap-2">
                    <legend className="text-xs font-medium text-[#4d5d50]">Nguyên liệu tạo thành</legend>
                    {selectableIngredients.length ? (
                      <ul className="grid gap-2">
                        {selectableIngredients.map((ingredient) => {
                          const checked = item.ingredientIds.includes(ingredient.id);
                          const amount = amountsMap(item)[ingredient.id] ?? emptyAmount();
                          const quantityValue = Number(amount.quantity);
                          const weightValue = Number(amount.weight);
                          const maxQuantity = ingredient.quantity ? Number(ingredient.quantity) : null;
                          const maxWeight = ingredient.weight ? Number(ingredient.weight) : null;
                          const quantityOver =
                            amount.quantity !== "" &&
                            Number.isFinite(quantityValue) &&
                            maxQuantity != null &&
                            Number.isFinite(maxQuantity) &&
                            quantityValue > maxQuantity;
                          const weightOver =
                            amount.weight !== "" &&
                            Number.isFinite(weightValue) &&
                            maxWeight != null &&
                            Number.isFinite(maxWeight) &&
                            weightValue > maxWeight;

                          return (
                            <li key={ingredient.id} className="rounded-lg border border-[#e8e9e0] bg-[#fdfdf9] px-2.5 py-2">
                              <label className="flex cursor-pointer items-start gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  className="mt-0.5"
                                  checked={checked}
                                  onChange={(event) => toggleIngredient(item.id, ingredient.id, event.target.checked)}
                                />
                                <span className="wrap-anywhere min-w-0 flex-1">
                                  {ingredientLabel(ingredient)}
                                  {(ingredient.quantity || ingredient.weight) && (
                                    <span className="mt-0.5 block text-xs font-normal text-[#5c695e]">
                                      Công thức gốc:{" "}
                                      {[
                                        ingredient.quantity
                                          ? `${measurement.format(Number(ingredient.quantity))}${ingredient.unit ? ` ${ingredient.unit}` : ""}`
                                          : "",
                                        ingredient.weight
                                          ? `${measurement.format(Number(ingredient.weight))} ${ingredient.weightUnit}`
                                          : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  )}
                                </span>
                              </label>

                              {checked && (
                                <div className="mt-2 grid gap-2 border-t border-[#eef0e6] pt-2 sm:grid-cols-2">
                                  <label className={labelStyle + (!ingredient.quantity ? " opacity-60" : "")}>
                                    Số lượng dùng
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        inputMode="decimal"
                                        disabled={!ingredient.quantity}
                                        className={
                                          !ingredient.quantity
                                            ? "w-full min-w-0 cursor-not-allowed rounded-lg border border-[#e4e5dc] bg-[#f0f1ea] px-2.5 py-2 text-sm text-[#8a948a]"
                                            : quantityOver
                                              ? "w-full min-w-0 rounded-lg border border-[#c45b5b] bg-[#fdecec] px-2.5 py-2 text-sm text-[#26362b] focus:border-[#c45b5b] focus:outline-none focus:ring-2 focus:ring-[#c45b5b]/25"
                                              : inputStyle
                                        }
                                        value={ingredient.quantity ? amount.quantity : ""}
                                        aria-invalid={quantityOver}
                                        max={maxQuantity ?? undefined}
                                        placeholder={ingredient.quantity || "—"}
                                        onChange={(event) =>
                                          updateAmount(item.id, ingredient.id, "quantity", event.target.value)
                                        }
                                      />
                                      {(ingredient.unit || !ingredient.quantity) && (
                                        <span className="shrink-0 text-xs text-[#5c695e]">
                                          {ingredient.unit || "—"}
                                        </span>
                                      )}
                                    </div>
                                  </label>
                                  <label className={labelStyle + (!ingredient.weight ? " opacity-60" : "")}>
                                    Khối lượng dùng
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        inputMode="decimal"
                                        disabled={!ingredient.weight}
                                        className={
                                          !ingredient.weight
                                            ? "w-full min-w-0 cursor-not-allowed rounded-lg border border-[#e4e5dc] bg-[#f0f1ea] px-2.5 py-2 text-sm text-[#8a948a]"
                                            : weightOver
                                              ? "w-full min-w-0 rounded-lg border border-[#c45b5b] bg-[#fdecec] px-2.5 py-2 text-sm text-[#26362b] focus:border-[#c45b5b] focus:outline-none focus:ring-2 focus:ring-[#c45b5b]/25"
                                              : inputStyle
                                        }
                                        value={ingredient.weight ? amount.weight : ""}
                                        aria-invalid={weightOver}
                                        max={maxWeight ?? undefined}
                                        placeholder={ingredient.weight || "—"}
                                        onChange={(event) =>
                                          updateAmount(item.id, ingredient.id, "weight", event.target.value)
                                        }
                                      />
                                      <span className="shrink-0 text-xs text-[#5c695e]">
                                        {ingredient.weight ? ingredient.weightUnit : "—"}
                                      </span>
                                    </div>
                                  </label>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-xs text-[#5c695e]">Chưa có nguyên liệu để chọn.</p>
                    )}
                  </fieldset>

                  <InstructionsEditor
                    key={`${item.id}-instructions`}
                    ref={(handle) => {
                      if (handle) editorRefs.current.set(item.id, handle);
                      else editorRefs.current.delete(item.id);
                    }}
                    initialContent={item.instructions}
                    label="Cách làm bán thành phẩm"
                    labelId={`semi-finished-instructions-${item.id}`}
                    placeholder="Ví dụ: Pha nước mắm với nước lọc, thêm tỏi ớt băm…"
                    required={false}
                    compact
                  />
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                onClick={() => setDraft([...editing, emptySemiFinished(newId())])}
              >
                <Plus aria-hidden="true" /> Thêm bán thành phẩm
              </Button>
            </div>

            <footer className="flex shrink-0 flex-col gap-2 border-t border-[#e8e9e0] px-4 py-3 sm:px-5">
              {editorError && (
                <p role="alert" className="text-xs text-[#9b2c2c]">{editorError}</p>
              )}
              <div className="flex justify-end">
                <Button type="button" className="h-10 bg-[#34513d] text-white hover:bg-[#2c4534]" onClick={commitEditor}>
                  Xong
                </Button>
              </div>
            </footer>
          </dialog>

          <dialog
            ref={previewDialog}
            aria-labelledby="semi-finished-preview-title"
            onClose={() => setPreviewItem(null)}
            className="fixed inset-0 m-auto max-h-[min(36rem,calc(100dvh-2rem))] w-[min(36rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-[#e0e1d7] bg-[#fdfdf9] p-0 text-[#26362b] shadow-xl open:flex backdrop:bg-[#1b2a20]/45"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8e9e0] px-4 py-3 sm:px-5">
              <div>
                <h2 id="semi-finished-preview-title" className="text-base font-semibold">
                  {previewItem?.name.trim() || "Cách làm bán thành phẩm"}
                </h2>
                <p className="text-xs text-[#5c695e]">Chỉ xem, không chỉnh sửa tại đây.</p>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-9" aria-label="Đóng" onClick={() => setPreviewItem(null)}>
                <X aria-hidden="true" />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              {previewItem && (
                <div className="rounded-lg border border-[#e8e9e0] bg-[#fbfcf6] px-3 py-3">
                  <InstructionsPreview content={previewItem.instructions} />
                </div>
              )}
            </div>
            <footer className="flex shrink-0 justify-end border-t border-[#e8e9e0] px-4 py-3 sm:px-5">
              <Button type="button" variant="outline" className="h-10" onClick={() => setPreviewItem(null)}>
                Đóng
              </Button>
            </footer>
          </dialog>
        </>,
        document.body,
      )}
    </fieldset>
  );
}

export function SemiFinishedViewer({
  items,
  ingredients,
  baseServings,
  people,
  onPeopleChange,
  showPeopleControl = false,
}: {
  items: SemiFinishedProduct[];
  ingredients: Ingredient[];
  baseServings: number;
  people?: string;
  onPeopleChange?: (value: string) => void;
  showPeopleControl?: boolean;
}) {
  const [previewItem, setPreviewItem] = useState<SemiFinishedProduct | null>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [internalPeople, setInternalPeople] = useState(String(baseServings));
  const peopleValue = people ?? internalPeople;
  const setPeopleValue = onPeopleChange ?? setInternalPeople;
  const count = Number(peopleValue);
  const validCount = Number.isSafeInteger(count) && count > 0;
  const factor = validCount ? count / baseServings : 1;
  const filled = items.filter(hasItemContent);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const element = previewDialog.current;
    if (!element) return;
    if (previewItem && !element.open) element.showModal();
    if (!previewItem && element.open) element.close();
  }, [previewItem]);

  if (!filled.length) return null;

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h4 className="font-semibold">Bán thành phẩm</h4>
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
              value={peopleValue}
              onChange={(event) => setPeopleValue(event.target.value)}
            />
          </label>
        )}
      </div>
      {validCount ? (
        <ul className="grid divide-y divide-[#e8e9e0] rounded-lg border border-[#e8e9e0] bg-[#fbfcf6]">
          {filled.map((item) => (
            <li key={item.id} className="grid gap-1 px-3 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="wrap-anywhere font-medium">{item.name.trim() || "Chưa đặt tên"}</span>
                {instructionsHaveText(item.instructions) && (
                  <button
                    type="button"
                    className="cursor-pointer text-xs text-[#34513d] underline underline-offset-2 hover:text-[#294b37]"
                    onClick={() => setPreviewItem(item)}
                  >
                    xem cách làm
                  </button>
                )}
              </div>
              <p className="wrap-anywhere text-xs text-[#5c695e]">
                {summarizeIngredients(item, ingredients, factor)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-xs text-[#5c695e]">Nhập số người ăn là số nguyên dương để tính nguyên liệu bán thành phẩm.</p>
      )}

      {portalReady && createPortal(
        <dialog
          ref={previewDialog}
          aria-labelledby="semi-finished-view-title"
          onClose={() => setPreviewItem(null)}
          className="fixed inset-0 m-auto max-h-[min(36rem,calc(100dvh-2rem))] w-[min(36rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-[#e0e1d7] bg-[#fdfdf9] p-0 text-[#26362b] shadow-xl open:flex backdrop:bg-[#1b2a20]/45"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8e9e0] px-4 py-3 sm:px-5">
            <div>
              <h2 id="semi-finished-view-title" className="text-base font-semibold">
                {previewItem?.name.trim() || "Cách làm bán thành phẩm"}
              </h2>
              <p className="text-xs text-[#5c695e]">Chỉ xem, không chỉnh sửa tại đây.</p>
            </div>
            <Button type="button" variant="ghost" size="icon" className="size-9" aria-label="Đóng" onClick={() => setPreviewItem(null)}>
              <X aria-hidden="true" />
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            {previewItem && (
              <div className="rounded-lg border border-[#e8e9e0] bg-[#fbfcf6] px-3 py-3">
                <InstructionsPreview content={previewItem.instructions} />
              </div>
            )}
          </div>
          <footer className="flex shrink-0 justify-end border-t border-[#e8e9e0] px-4 py-3 sm:px-5">
            <Button type="button" variant="outline" className="h-10" onClick={() => setPreviewItem(null)}>
              Đóng
            </Button>
          </footer>
        </dialog>,
        document.body,
      )}
    </section>
  );
}
