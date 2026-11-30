<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\DisciplineRequest;
use App\Models\AdminActivity;
use App\Models\Discipline;
use App\Support\CatalogOptions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

/**
 * Disciplines in Admin · Discipline e città: add, edit (name, hidden or
 * visible) and order. They are never deleted: trainers may use them.
 * Every change goes in the "Registro attività".
 */
class AdminDisciplineController extends Controller
{
    public function store(DisciplineRequest $request): RedirectResponse
    {
        $name = trim($request->string('name')->value());

        $discipline = Discipline::create([
            'name' => $name,
            // Fixed from now on: it is in the search URLs (?disciplina=…).
            'slug' => Str::slug($name),
            'category' => $request->string('category')->value() ?: null,
            // At the end of the list.
            'sort' => (int) Discipline::max('sort') + 10,
        ]);

        AdminActivity::log('discipline.created', $discipline, "Disciplina «{$name}» aggiunta");
        Inertia::flash('toast', ['type' => 'success', 'message' => "«{$name}» aggiunta."]);

        return back();
    }

    /** The slug stays the same when the name changes, so shared links keep working. */
    public function update(DisciplineRequest $request, Discipline $discipline): RedirectResponse
    {
        $discipline->update([
            'name' => trim($request->string('name')->value()),
            'category' => $request->has('category') ? ($request->string('category')->value() ?: null) : $discipline->category,
            'is_active' => $request->boolean('is_active', $discipline->is_active),
        ]);

        AdminActivity::log('discipline.updated', $discipline, "Disciplina «{$discipline->name}» modificata".($discipline->is_active ? '' : ' (nascosta)'));
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Modifiche salvate.']);

        return back();
    }

    /**
     * The ↑ ↓ arrows: swaps the discipline with the one before or after it
     * in its category (the menus show them category by category).
     */
    public function move(Request $request, Discipline $discipline): RedirectResponse
    {
        $direction = $request->validate(['direction' => ['required', 'in:up,down']])['direction'];

        DB::transaction(function () use ($discipline, $direction) {
            $disciplines = Discipline::query()->ordered()->get(['id', 'category']);
            $ids = $disciplines->pluck('id')->all();
            $index = array_search($discipline->id, $ids, true);

            if (! is_int($index)) {
                return;
            }

            $other = $direction === 'up' ? $index - 1 : $index + 1;

            // Already first (↑) or last (↓) of its category: nothing to swap.
            if (! isset($ids[$other]) || $disciplines->get($other)?->category !== $discipline->category) {
                return;
            }

            [$ids[$index], $ids[$other]] = [$ids[$other], $ids[$index]];

            // Numbers 10, 20, 30…: room to insert one in between later.
            foreach ($ids as $position => $id) {
                Discipline::whereKey($id)->update(['sort' => ($position + 1) * 10]);
            }
        });

        // The updates above skip the model events: the lists in the cache are old.
        CatalogOptions::flush();

        return back();
    }
}
