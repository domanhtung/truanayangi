"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, X } from "lucide-react";
import type { JSONContent } from "@tiptap/react";

import { Button } from "@/components/ui/button";
import type { Ingredient } from "@/app/ingredients";
import type { InstructionsEditorHandle } from "@/app/instructions-editor";
import type { InstructionsContent, SemiFinishedProduct } from "@/lib/dish-types";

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
  return { id, name: "", ingredientIds: [], instructions: "" };
}

const inputStyle = "w-full min-w-0 rounded-lg border border-[#dedfd6] bg-[#fdfdf9] px-2.5 py-2 text-sm text-[#26362b] focus:border-[#55745b] focus:outline-none focus:ring-2 focus:ring-[#55745b]/25";
const labelStyle = "grid min-w-0 gap-1 text-xs font-medium text-[#4d5d50]";

function newId() {
  return crypto.getRandomValues(new Uint32Array(4)).join("-");
}

function cloneItems(items: SemiFinishedItem[]) {
  return items.map((item) => ({
    ...item,
    ingredientIds: [...item.ingredientIds],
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

function summarizeIngredients(item: SemiFinishedItem, ingredients: Ingredient[]) {
  const names = item.ingredientIds
    .map((id) => ingredients.find((ingredient) => ingredient.id === id))
    .filter((ingredient): ingredient is Ingredient => Boolean(ingredient))
    .map(ingredientLabel);
  if (!names.length) return "Chưa chọn nguyên liệu";
  return names.join(", ");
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
        return { ...item, ingredientIds };
      }),
    );
  }

  function openEditor() {
    editorRefs.current.clear();
    setDraft(cloneItems(items.length ? items : [emptySemiFinished()]));
    dialog.current?.showModal();
  }

  function discardEditor() {
    editorRefs.current.clear();
    setDraft(null);
    dialog.current?.close();
  }

  function commitEditor() {
    const next = (draft ?? [])
      .map((item) => {
        const read = editorRefs.current.get(item.id)?.read();
        return {
          ...item,
          instructions: read?.document ?? item.instructions,
        };
      })
      .filter(hasItemContent);
    onChange(next.length ? cloneItems(next) : []);
    editorRefs.current.clear();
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
                <p className="text-xs text-[#5c695e]">Chọn nguyên liệu tạo nên từng phần và ghi cách làm riêng.</p>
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
                      <ul className="grid gap-1.5 sm:grid-cols-2">
                        {selectableIngredients.map((ingredient) => {
                          const checked = item.ingredientIds.includes(ingredient.id);
                          return (
                            <li key={ingredient.id}>
                              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#e8e9e0] bg-[#fdfdf9] px-2.5 py-2 text-sm">
                                <input
                                  type="checkbox"
                                  className="mt-0.5"
                                  checked={checked}
                                  onChange={(event) => toggleIngredient(item.id, ingredient.id, event.target.checked)}
                                />
                                <span className="wrap-anywhere">{ingredientLabel(ingredient)}</span>
                              </label>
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

            <footer className="flex shrink-0 justify-end border-t border-[#e8e9e0] px-4 py-3 sm:px-5">
              <Button type="button" className="h-10 bg-[#34513d] text-white hover:bg-[#2c4534]" onClick={commitEditor}>
                Xong
              </Button>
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
}: {
  items: SemiFinishedProduct[];
  ingredients: Ingredient[];
}) {
  const [previewItem, setPreviewItem] = useState<SemiFinishedProduct | null>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [portalReady, setPortalReady] = useState(false);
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
      <h4 className="font-semibold">Bán thành phẩm</h4>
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
