"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpen, CalendarDays, ChefHat, ChevronDown, ChevronLeft, ChevronRight, Clock, Plus, Search, Trash2, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { deleteDishesFromServer, fetchDishes, fetchDishesPage, saveDishToServer, useDishes, type Dish } from "@/lib/dishes";
import { addDishesToActiveTrip, useActiveHolidayTrip } from "@/lib/holiday-trips";
import type { InstructionsEditorHandle } from "@/app/instructions-editor";
import { Card, CardContent } from "@/components/ui/card";
import { IngredientCalculator, IngredientEditor, emptyIngredient } from "@/app/ingredients";
import {
  SemiFinishedEditor,
  SemiFinishedViewer,
  instructionsHaveText,
  validateSemiFinishedAmounts,
  type SemiFinishedItem,
} from "@/app/semi-finished";
import { COOKING_METHODS, DISH_TYPES } from "@/lib/dish-categories";

const InstructionsEditor = dynamic(() => import("@/app/instructions-editor").then((module) => module.InstructionsEditor), {
  ssr: false,
  loading: () => <p className="min-h-36 text-sm text-[#5c695e]" role="status">Đang tải trình chỉnh sửa cách làm…</p>,
});
const InstructionsPreview = dynamic(() => import("@/app/instructions-editor").then((module) => module.InstructionsPreview), { ssr: false });

const categories = [...COOKING_METHODS];
const dishTypes = [...DISH_TYPES];

const previousBaseServings = 4;
const PAGE_SIZE = 10;

function recipeServings(dish: Dish) {
  return dish.baseServings ?? previousBaseServings;
}

function DishScaledAmounts({ dish }: { dish: Dish }) {
  const baseServings = recipeServings(dish);
  const [people, setPeople] = useState(String(baseServings));
  const ingredients = Array.isArray(dish.ingredients) ? dish.ingredients : [];
  const semiFinished = Array.isArray(dish.semiFinished) ? dish.semiFinished : [];

  if (!ingredients.length) return null;

  return (
    <div className="grid gap-4">
      <IngredientCalculator
        key={baseServings}
        ingredients={ingredients}
        baseServings={baseServings}
        people={people}
        onPeopleChange={setPeople}
      />
      {semiFinished.length > 0 && (
        <SemiFinishedViewer
          items={semiFinished}
          ingredients={ingredients}
          baseServings={baseServings}
          people={people}
          onPeopleChange={setPeople}
        />
      )}
    </div>
  );
}

const field = "w-full rounded-lg border border-[#dedfd6] bg-[#fdfdf9] px-3 py-2.5 text-sm text-[#26362b] placeholder:text-[#6d776d] focus:border-[#55745b] focus:outline-none focus:ring-2 focus:ring-[#55745b]/25";
const label = "grid min-w-0 gap-2 text-sm font-medium text-[#26362b]";
const primaryButton = "h-10 rounded-lg bg-[#294b37] px-4 text-white hover:bg-[#365d46]";

function focusCancel(button: HTMLButtonElement | null) {
  button?.focus();
}

export default function RecipeNotebook() {
  const { refresh } = useDishes();
  const { trip: activeTrip } = useActiveHolidayTrip();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  const silentReloadRef = useRef(false);
  const [editing, setEditing] = useState<Dish | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingToTrip, setAddingToTrip] = useState(false);
  const instructionsEditor = useRef<InstructionsEditorHandle>(null);
  const [ingredientRows, setIngredientRows] = useState(() => [emptyIngredient()]);
  const [semiFinishedItems, setSemiFinishedItems] = useState<SemiFinishedItem[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState("");
  const [dishType, setDishType] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDeletion, setPendingDeletion] = useState<Dish[]>([]);
  const deleteTrigger = useRef<HTMLElement>(null);
  const listTitle = useRef<HTMLHeadingElement>(null);
  const [deleteFeedback, setDeleteFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  const filterCategories = [...new Set([...categories, category].filter(Boolean))];
  const filterDishTypes = [...new Set([...dishTypes, dishType].filter(Boolean))];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const visibleDishes = dishes;
  const selectedDishes = visibleDishes.filter((dish) => selectedIds.includes(dish.id));
  const allVisibleSelected = visibleDishes.length > 0 && selectedDishes.length === visibleDishes.length;
  const hasActiveFilters = Boolean(total || debouncedQuery || category || dishType);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [debouncedQuery, category, dishType]);

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      const silent = silentReloadRef.current;
      silentReloadRef.current = false;
      if (!silent) setLoading(true);
      try {
        const result = await fetchDishesPage({
          page,
          pageSize: PAGE_SIZE,
          q: debouncedQuery,
          category,
          dishType,
        });
        if (cancelled) return;

        const nextTotalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
        if (page > nextTotalPages) {
          setPage(nextTotalPages);
          return;
        }

        setDishes(result.dishes);
        setTotal(result.total);
        setStorageError(false);
      } catch {
        if (!cancelled) {
          if (!silent) {
            setDishes([]);
            setTotal(0);
          }
          setStorageError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPage();
    return () => {
      cancelled = true;
    };
  }, [page, debouncedQuery, category, dishType, listVersion]);

  function reloadList(options?: { silent?: boolean }) {
    silentReloadRef.current = Boolean(options?.silent);
    setListVersion((version) => version + 1);
  }

  function toggleSelection(id: string, checked: boolean) {
    setSelectedIds((current) => checked ? [...current, id] : current.filter((selected) => selected !== id));
  }

  function requestDeletion(targets: Dish[], trigger: HTMLElement) {
    deleteTrigger.current = trigger;
    setPendingDeletion(targets);
    setDeleteFeedback(null);
  }

  function cancelDeletion() {
    setPendingDeletion([]);
    deleteTrigger.current?.focus();
  }

  async function addSelectedToActiveTrip() {
    if (!selectedDishes.length || addingToTrip) return;
    if (!activeTrip) {
      setDeleteFeedback({ text: "Chưa có kỳ nghỉ đang mở. Hãy tạo hoặc mở một kỳ ở trang Kỳ nghỉ.", error: true });
      return;
    }

    setAddingToTrip(true);
    setDeleteFeedback(null);
    try {
      const result = await addDishesToActiveTrip(selectedDishes.map((dish) => dish.id));
      const parts = [
        result.added ? `Đã thêm ${result.added} món vào “${result.trip.name}”.` : null,
        result.alreadyPresent ? `${result.alreadyPresent} món đã có sẵn.` : null,
      ].filter(Boolean);
      setDeleteFeedback({
        text: parts.join(" ") || `Không có món mới để thêm vào “${result.trip.name}”.`,
      });
      setSelectedIds([]);
    } catch (error) {
      setDeleteFeedback({
        text: error instanceof Error ? error.message : "Không thể thêm món vào kỳ nghỉ.",
        error: true,
      });
    } finally {
      setAddingToTrip(false);
    }
  }

  async function confirmDeletion() {
    if (!pendingDeletion.length || deleting) return;

    const targets = pendingDeletion;
    const ids = targets.map((dish) => dish.id);
    const idSet = new Set(ids);
    setDeleting(true);
    setPendingDeletion([]);
    listTitle.current?.focus();

    try {
      const removedCount = await deleteDishesFromServer(ids);
      await refresh();
      setDishes((current) => current.filter((dish) => !idSet.has(dish.id)));
      setTotal((count) => Math.max(0, count - removedCount));
      reloadList({ silent: true });
      setSelectedIds((current) => current.filter((id) => !idSet.has(id)));
      if (editing && idSet.has(editing.id)) changeForm(null);
      setDeleteFeedback({ text: removedCount ? `Đã xóa ${removedCount} món.` : "Các món đã chọn đã được xóa." });
    } catch {
      setDeleteFeedback({ text: "Không thể xóa món ăn. Hãy thử lại sau.", error: true });
    } finally {
      setDeleting(false);
    }
  }

  function changeForm(dish: Dish | null) {
    setEditing(dish);
    setIngredientRows(Array.isArray(dish?.ingredients) && dish.ingredients.length ? dish.ingredients : [emptyIngredient()]);
    setSemiFinishedItems(Array.isArray(dish?.semiFinished) ? dish.semiFinished : []);
    setFeedback(null);
    requestAnimationFrame(() => nameInput.current?.focus());
  }

  async function saveDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const baseServings = Number(value("baseServings"));
    if (!Number.isSafeInteger(baseServings) || baseServings < 1) {
      setFeedback({ text: "Hãy nhập số người theo công thức gốc là số nguyên dương.", error: true });
      return;
    }

    const ingredients = ingredientRows.map((row) => ({
      ...row,
      name: row.name.trim(),
      unit: row.unit.trim(),
    })).filter((row) => row.name || row.quantity || row.weight || row.unit);
    const invalidIngredient = ingredients.some((row) =>
      !row.name || (!row.quantity && !row.weight) ||
      (row.unit && !row.quantity) ||
      [row.quantity, row.weight].some((amount) => amount && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)),
    );
    if (invalidIngredient) {
      setFeedback({ text: "Mỗi nguyên liệu cần có tên và ít nhất một số lượng hoặc khối lượng lớn hơn 0. Hãy điền số lượng nếu đã ghi đơn vị đếm.", error: true });
      return;
    }

    const instructions = instructionsEditor.current?.read();
    if (!instructions?.text) {
      setFeedback({ text: "Hãy điền cách làm.", error: true });
      return;
    }
    if (instructions.text.length > 20000) {
      setFeedback({ text: "Cách làm chỉ được tối đa 20.000 ký tự.", error: true });
      return;
    }

    const ingredientIds = new Set(ingredients.map((row) => row.id));
    const semiFinished = semiFinishedItems
      .map((item) => {
        const selectedIds = item.ingredientIds.filter((id) => ingredientIds.has(id));
        const ingredientAmounts = Object.fromEntries(
          selectedIds.map((id) => [
            id,
            {
              quantity: item.ingredientAmounts?.[id]?.quantity ?? "",
              weight: item.ingredientAmounts?.[id]?.weight ?? "",
            },
          ]),
        );
        return {
          ...item,
          name: item.name.trim(),
          ingredientIds: selectedIds,
          ingredientAmounts,
        };
      })
      .filter((item) => item.name || item.ingredientIds.length || instructionsHaveText(item.instructions));

    const invalidSemiFinished = semiFinished.some((item) => !item.name || !item.ingredientIds.length);
    if (invalidSemiFinished) {
      setFeedback({ text: "Mỗi bán thành phẩm cần có tên và ít nhất một nguyên liệu.", error: true });
      return;
    }

    const semiFinishedAmountError = validateSemiFinishedAmounts(semiFinished, ingredients);
    if (semiFinishedAmountError) {
      setFeedback({ text: semiFinishedAmountError, error: true });
      return;
    }

    const dish: Dish = {
      id: editing?.id ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
      name: value("name"),
      category: value("category"),
      dishType: value("dishType"),
      ingredients,
      previousIngredients: typeof editing?.ingredients === "string" ? editing.ingredients : editing?.previousIngredients,
      semiFinished,
      instructions: instructions.document,
      minutes: value("minutes"),
      servings: editing?.servings,
      baseServings,
      notes: value("notes"),
    };

    const validCategory = categories.includes(dish.category as (typeof categories)[number])
      || dish.category === editing?.category;
    const validDishType = dishTypes.includes(dish.dishType as (typeof dishTypes)[number])
      || dish.dishType === editing?.dishType;
    if (!dish.name || !validCategory || !dish.dishType || !validDishType) {
      setFeedback({ text: "Hãy nhập tên món, chọn loại món và cách chế biến.", error: true });
      return;
    }

    const wasEditing = Boolean(editing);
    setSaving(true);
    try {
      if (wasEditing) {
        const currentDishes = await fetchDishes();
        if (!currentDishes.some((item) => item.id === dish.id)) {
          setFeedback({ text: "Món này đã bị xóa. Hãy hủy chỉnh sửa để quay về biểu mẫu thêm món.", error: true });
          return;
        }
      }
      const saved = await saveDishToServer(dish);
      await refresh();
      setDishes((current) => {
        const index = current.findIndex((item) => item.id === saved.id);
        if (index >= 0) {
          const next = [...current];
          next[index] = saved;
          return next;
        }
        if (!wasEditing && page === 1) {
          return [saved, ...current].slice(0, PAGE_SIZE);
        }
        return current;
      });
      if (!wasEditing) setTotal((count) => count + 1);
      reloadList({ silent: true });
    } catch {
      setFeedback({ text: "Không thể lưu món ăn. Hãy thử lại sau.", error: true });
      return;
    } finally {
      setSaving(false);
    }

    setFormRevision((revision) => revision + 1);
    setEditing(null);
    setIngredientRows([emptyIngredient()]);
    setSemiFinishedItems([]);
    setSelectedIds([]);
    setFeedback({ text: wasEditing ? "Đã cập nhật món ăn." : "Đã lưu món ăn." });
  }

  return (
    <div className="min-h-dvh bg-[#f5f5ed] text-[#26362b]">
      <header className="mx-auto max-w-7xl px-5 pt-8 sm:px-8 lg:px-12">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">Sổ tay món ăn</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#5c695e] sm:text-base">Ghi lại công thức yêu thích để dễ tìm khi vào bếp.</p>
      </header>

      <main className="mx-auto grid max-w-7xl items-start gap-7 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:px-12">
        <section aria-labelledby="form-title">
          <Card className="overflow-visible bg-[#fffffb] ring-[#dbe0d3] [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
            <form key={editing?.id ?? formRevision} className="grid gap-(--card-spacing)" onSubmit={saveDish}>
              <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#e8e9e0] bg-[#fffffb]/95 px-(--card-spacing) pb-(--card-spacing) pt-(--card-spacing) backdrop-blur-sm rounded-t-xl">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e8eee1] text-[#34513d]">
                    {editing ? <BookOpen className="size-5" aria-hidden="true" /> : <Plus className="size-5" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <h2 id="form-title" className="text-lg font-semibold">{editing ? "Chỉnh sửa món ăn" : "Thêm món ăn"}</h2>
                    <p className="text-sm text-[#5c695e]">Các trường có dấu * là bắt buộc.</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={storageError || saving} className={primaryButton}>
                    {saving ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Lưu món ăn"}
                  </Button>
                  {editing && (
                    <Button type="button" variant="outline" className="h-10" onClick={() => changeForm(null)}>
                      Hủy chỉnh sửa
                    </Button>
                  )}
                  {feedback && (
                    <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-sm text-red-800" : "text-sm text-[#34513d]"}>
                      {feedback.text}
                    </p>
                  )}
                </div>
              </div>
              <CardContent className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={label}>
                    Tên món *
                    <input ref={nameInput} name="name" className={field} defaultValue={editing?.name} placeholder="Ví dụ: Gà kho gừng" maxLength={120} required />
                  </label>
                  <label className={label}>
                    Loại món *
                    <select name="dishType" className={field} defaultValue={editing?.dishType ?? ""} required>
                      <option value="" disabled>Chọn loại món</option>
                      {editing?.dishType && !dishTypes.includes(editing.dishType as (typeof dishTypes)[number]) && (
                        <option value={editing.dishType}>{editing.dishType} (danh mục cũ)</option>
                      )}
                      {dishTypes.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                </div>
                <label className={label}>
                  Cách chế biến *
                  <select name="category" className={field} defaultValue={editing?.category ?? ""} required>
                    <option value="" disabled>Chọn cách chế biến</option>
                    {editing?.category && !categories.includes(editing.category as (typeof categories)[number]) && (
                      <option value={editing.category}>{editing.category} (danh mục cũ)</option>
                    )}
                    {categories.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={label}>
                    Thời gian (phút)
                    <input name="minutes" className={field} type="number" min={1} max={14400} defaultValue={editing?.minutes} placeholder="30" />
                  </label>
                  <label className={label}>
                    Số người theo công thức gốc *
                    <input
                      name="baseServings"
                      className={field}
                      type="number"
                      min={1}
                      max={Number.MAX_SAFE_INTEGER}
                      step={1}
                      defaultValue={editing && Array.isArray(editing.ingredients) ? recipeServings(editing) : editing?.servings}
                      placeholder="Ví dụ: 6"
                      required
                    />
                  </label>
                </div>
                <IngredientEditor
                  rows={ingredientRows}
                  onChange={setIngredientRows}
                  previousIngredients={typeof editing?.ingredients === "string" ? editing.ingredients : editing?.previousIngredients}
                />
                <SemiFinishedEditor
                  items={semiFinishedItems}
                  onChange={setSemiFinishedItems}
                  ingredients={ingredientRows}
                />
                <InstructionsEditor ref={instructionsEditor} initialContent={editing?.instructions} />
                <label className={label}>
                  Ghi chú
                  <textarea name="notes" className={field} defaultValue={editing?.notes} rows={2} maxLength={5000} placeholder="Mẹo nấu, cách bảo quản hoặc món ăn kèm" />
                </label>
              </CardContent>
            </form>
          </Card>
        </section>

        <section aria-labelledby="list-title" className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="list-title" ref={listTitle} tabIndex={-1} className="font-serif text-3xl tracking-tight">Món đã lưu</h2>
            <span className="rounded-full bg-[#e6ecde] px-3 py-1 text-sm font-medium text-[#34513d]">{total} món</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label className="relative">
              <span className="sr-only">Tìm theo tên món</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5c695e]" aria-hidden="true" />
              <input type="search" className={field + " pl-9"} placeholder="Tìm theo tên món" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <select aria-label="Lọc theo loại món" className={field} value={dishType} onChange={(event) => setDishType(event.target.value)}>
              <option value="">Mọi loại món</option>
              {filterDishTypes.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Lọc theo cách chế biến" className={field} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">Mọi cách chế biến</option>
              {filterCategories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>

          {visibleDishes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedIds(allVisibleSelected ? [] : visibleDishes.map((dish) => dish.id))}
              >
                {allVisibleSelected ? "Bỏ chọn tất cả" : "Chọn tất cả món đang hiển thị"}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!selectedDishes.length || !activeTrip || addingToTrip}
                  title={activeTrip ? `Thêm vào “${activeTrip.name}”` : "Chưa có kỳ nghỉ đang mở"}
                  onClick={() => void addSelectedToActiveTrip()}
                >
                  <CalendarDays aria-hidden="true" />
                  {addingToTrip
                    ? "Đang thêm…"
                    : activeTrip
                      ? (selectedDishes.length ? `Thêm ${selectedDishes.length} món vào kỳ nghỉ` : "Thêm vào kỳ nghỉ")
                      : "Thêm vào kỳ nghỉ"}
                </Button>
                <Button type="button" variant="destructive" disabled={!selectedDishes.length} onClick={(event) => requestDeletion(selectedDishes, event.currentTarget)}>
                  <Trash2 aria-hidden="true" />
                  {selectedDishes.length ? `Xóa ${selectedDishes.length} món` : "Xóa món đã chọn"}
                </Button>
              </div>
            </div>
          )}
          {deleteFeedback && (
            <p role={deleteFeedback.error ? "alert" : "status"} className={deleteFeedback.error ? "text-sm text-red-800" : "text-sm text-[#34513d]"}>
              {deleteFeedback.text}
            </p>
          )}

          {storageError ? (
            <p role="alert" className="rounded-xl bg-white p-5 text-sm text-red-800">Không thể tải danh sách món ăn từ cơ sở dữ liệu.</p>
          ) : loading && dishes.length === 0 ? (
            <p role="status" className="rounded-xl border border-dashed border-[#c6cfc0] bg-[#fbfcf6] px-5 py-12 text-center text-sm text-[#5c695e]">
              Đang tải món đã lưu…
            </p>
          ) : visibleDishes.length === 0 ? (
            <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-[#c6cfc0] bg-[#fbfcf6] px-5 py-12 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-[#e8eee1] text-[#34513d]">
                <ChefHat className="size-7" aria-hidden="true" />
              </span>
              <h3 className="font-semibold">{hasActiveFilters ? "Không tìm thấy món phù hợp" : "Chưa có món ăn nào"}</h3>
              <p className="max-w-xs text-sm text-[#5c695e]">{hasActiveFilters ? "Thử đổi từ khóa, loại món hoặc cách chế biến." : "Điền biểu mẫu để lưu món ăn đầu tiên."}</p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {visibleDishes.map((dish) => (
                <li key={dish.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                  <label className="grid min-h-12 min-w-8 cursor-pointer place-items-center pt-1">
                    <span className="sr-only">Chọn món {dish.name}</span>
                    <input
                      type="checkbox"
                      className="size-4 cursor-pointer accent-[#294b37]"
                      checked={selectedIds.includes(dish.id)}
                      onChange={(event) => toggleSelection(dish.id, event.target.checked)}
                    />
                  </label>
                  <details className="group rounded-xl border border-[#dbe0d3] bg-[#fffffb]">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-4 focus-visible:outline-2 focus-visible:outline-[#55745b] [&::-webkit-details-marker]:hidden">
                      <div className="min-w-0">
                        <h3 className="break-words font-semibold">{dish.name}</h3>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#5c695e]">
                          {dish.dishType && (
                            <span className="rounded-full bg-[#e8eee1] px-2 py-0.5 text-[#34513d]">{dish.dishType}</span>
                          )}
                          <span className="rounded-full bg-[#f0f3ea] px-2 py-0.5 text-[#34513d]">{dish.category}</span>
                          {dish.minutes && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden="true" />{dish.minutes} phút</span>}
                          {Array.isArray(dish.ingredients) && <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden="true" />Gốc {recipeServings(dish)} người</span>}
                          {typeof dish.ingredients === "string" && dish.servings && <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden="true" />{dish.servings} người</span>}
                        </div>
                      </div>
                      <ChevronDown className="size-4 shrink-0 text-[#5c695e] group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="grid gap-4 border-t border-[#e8e9e0] p-4 text-sm">
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" onClick={() => changeForm(dish)}>Chỉnh sửa</Button>
                        <Button type="button" variant="destructive" onClick={(event) => requestDeletion([dish], event.currentTarget)}>
                          <Trash2 aria-hidden="true" /> Xóa món
                        </Button>
                      </div>
                      {Array.isArray(dish.ingredients) && dish.ingredients.length > 0 && (
                        <DishScaledAmounts key={dish.id} dish={dish} />
                      )}
                      {(typeof dish.ingredients === "string" ? dish.ingredients : dish.previousIngredients) && (
                        <div>
                          <h4 className="mb-1 font-semibold">
                            Nguyên liệu đã ghi trước đây{dish.servings && ` (${dish.servings} người)`}
                          </h4>
                          <p className="wrap-anywhere whitespace-pre-wrap text-[#4d5d50]">
                            {typeof dish.ingredients === "string" ? dish.ingredients : dish.previousIngredients}
                          </p>
                        </div>
                      )}
                      <div>
                        <h4 className="mb-1 font-semibold">Cách làm</h4>
                        <InstructionsPreview content={dish.instructions} />
                      </div>
                      {dish.notes && (
                        <div>
                          <h4 className="mb-1 font-semibold">Ghi chú</h4>
                          <p className="wrap-anywhere whitespace-pre-wrap text-[#4d5d50]">{dish.notes}</p>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}

          {total > PAGE_SIZE && (
            <nav aria-label="Phân trang món đã lưu" className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#5c695e]">
                Trang {page} / {totalPages}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1 || loading}
                  onClick={() => {
                    setSelectedIds([]);
                    setPage((current) => Math.max(1, current - 1));
                  }}
                >
                  <ChevronLeft aria-hidden="true" /> Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= totalPages || loading}
                  onClick={() => {
                    setSelectedIds([]);
                    setPage((current) => Math.min(totalPages, current + 1));
                  }}
                >
                  Sau <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            </nav>
          )}

          <p className="text-xs text-[#5c695e]">Món ăn được lưu trên cơ sở dữ liệu Neon.</p>
        </section>
      </main>
      {pendingDeletion.length > 0 && (
        <section
          aria-labelledby="delete-toast-title"
          aria-describedby="delete-toast-description"
          className="fixed inset-x-4 bottom-4 z-50 flex items-start gap-3 rounded-xl border border-[#dbe0d3] bg-[#fffffb] p-4 shadow-xl sm:left-auto sm:w-96"
          onKeyDown={(event) => {
            if (event.key === "Escape") cancelDeletion();
          }}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-50 text-red-700">
            <Trash2 className="size-4" aria-hidden="true" />
          </span>
          <div className="grid min-w-0 flex-1 gap-2">
            <h2 id="delete-toast-title" className="wrap-anywhere text-sm font-semibold" role="status">
              {pendingDeletion.length === 1
                ? `Xóa món “${pendingDeletion[0].name}”?`
                : `Xóa ${pendingDeletion.length} món đã chọn?`}
            </h2>
            <p id="delete-toast-description" className="text-sm text-[#5c695e]">Thao tác này không thể hoàn tác.</p>
            <div className="mt-1 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={cancelDeletion} ref={focusCancel}>Hủy</Button>
              <Button type="button" variant="destructive" disabled={deleting} onClick={() => void confirmDeletion()}>
                {deleting ? "Đang xóa…" : "Xác nhận xóa"}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
