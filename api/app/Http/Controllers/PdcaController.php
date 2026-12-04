<?php

namespace App\Http\Controllers;

use App\Models\PdcaActionPlan;
use App\Models\PdcaProject;
use App\Services\PdcaAiService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PdcaController extends Controller
{
    public function __construct(protected PdcaAiService $pdcaAi)
    {
    }

    /**
     * Lightweight portal data summary (no AI call).
     */
    public function portalSummary(): JsonResponse
    {
        $snapshot = $this->pdcaAi->collectPortalDataSnapshot('all');

        return response()->json([
            'success' => true,
            'summary' => $snapshot['summary'],
        ]);
    }

    /**
     * By-request AI Problem Suggestions based on all live portal data.
     */
    public function suggestProblems(Request $request): JsonResponse
    {
        $focusArea = trim((string) $request->input('focus_area', 'all'));
        $customNote = trim((string) $request->input('custom_note', ''));

        $allowedFocus = ['all', 'nps_ssi', 'booking', 'sales', 'leads'];
        if (!in_array($focusArea, $allowedFocus, true)) {
            $focusArea = 'all';
        }

        $result = $this->pdcaAi->suggestProblems($focusArea, $customNote);

        return response()->json([
            'success' => true,
            'suggestions' => $result['suggestions'],
            'snapshot_summary' => $result['snapshot_summary'],
            'source' => $result['source'],
        ]);
    }

    /**
     * Step 1: Clarify problem statement.
     */
    public function clarify(Request $request): JsonResponse
    {
        $problem = trim((string) $request->input('problem', ''));
        $context = trim((string) $request->input('context', ''));
        $chatHistory = $request->input('clarification_chat', []);

        if ($problem === '') {
            return response()->json([
                'success' => false,
                'message' => 'Kendala utama wajib diisi.',
            ], 422);
        }

        $res = $this->pdcaAi->clarifyProblem(
            $problem,
            $context,
            is_array($chatHistory) ? $chatHistory : []
        );

        return response()->json([
            'success' => true,
            'isClear' => $res['isClear'],
            'message' => $res['message'],
            'questions' => $res['questions'],
        ]);
    }

    /**
     * Step 2: Suggest 5-Whys answers for a node.
     */
    public function suggestWhy(Request $request): JsonResponse
    {
        $problem = trim((string) $request->input('problem', ''));
        $context = trim((string) $request->input('context', ''));
        $level = max(0, min(5, (int) $request->input('level', 0)));
        $pathContext = $request->input('path_context', []);

        if ($problem === '') {
            return response()->json([
                'success' => false,
                'message' => 'Kendala utama wajib diisi.',
            ], 422);
        }

        $res = $this->pdcaAi->suggestWhyAnswer(
            $problem,
            $context,
            $level,
            is_array($pathContext) ? $pathContext : []
        );

        return response()->json([
            'success' => true,
            'suggestions' => $res['suggestions'],
        ]);
    }

    /**
     * Step 2: Generate RCA markdown summary from completed 5-Whys nodes.
     */
    public function analyzeRca(Request $request): JsonResponse
    {
        $problem = trim((string) $request->input('problem', ''));
        $context = trim((string) $request->input('context', ''));
        $whyNodes = $request->input('why_nodes', []);

        if ($problem === '') {
            return response()->json([
                'success' => false,
                'message' => 'Kendala utama wajib diisi.',
            ], 422);
        }

        $rcaResult = $this->pdcaAi->analyzeRootCause(
            $problem,
            $context,
            is_array($whyNodes) ? $whyNodes : []
        );

        return response()->json([
            'success' => true,
            'rca_result' => $rcaResult,
        ]);
    }

    /**
     * Step 3: Suggest KPI Parameters & SMART Action Plans.
     */
    public function suggestPlan(Request $request): JsonResponse
    {
        $problem = trim((string) $request->input('problem', ''));
        $context = trim((string) $request->input('context', ''));
        $rcaResult = trim((string) $request->input('rca_result', ''));

        if ($problem === '' || $rcaResult === '') {
            return response()->json([
                'success' => false,
                'message' => 'Kendala dan hasil Root Cause wajib tersedia.',
            ], 422);
        }

        $res = $this->pdcaAi->suggestPlan($problem, $context, $rcaResult);

        return response()->json([
            'success' => true,
            'parameters' => $res['parameters'],
            'actionPlans' => $res['actionPlans'],
        ]);
    }

    /**
     * List PDCA projects (filter by status: all | draft | active | completed, and search).
     */
    public function index(Request $request): JsonResponse
    {
        $status = trim((string) $request->query('status', 'all'));
        $search = trim((string) $request->query('search', ''));

        $query = PdcaProject::with('actionPlans');

        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('problem', 'like', "%{$search}%")
                    ->orWhere('context', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%");
            });
        }

        $projects = $query
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $projects,
        ]);
    }

    /**
     * Show single PDCA project with ordered action plans.
     */
    public function show(int $id): JsonResponse
    {
        $project = PdcaProject::with('actionPlans')->find($id);
        if (!$project) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $project,
        ]);
    }

    /**
     * Create a new PDCA project (draft or active plan).
     */
    public function store(Request $request): JsonResponse
    {
        $problem = trim((string) $request->input('problem', ''));
        if ($problem === '') {
            return response()->json([
                'success' => false,
                'message' => 'Kendala utama wajib diisi sebelum menyimpan.',
            ], 422);
        }

        $status = trim((string) $request->input('status', 'draft'));
        if (!in_array($status, ['draft', 'active', 'completed'], true)) {
            $status = 'draft';
        }

        $actionPlans = $request->input('action_plans', []);
        if ($status === 'active' && (!is_array($actionPlans) || count($actionPlans) === 0)) {
            return response()->json([
                'success' => false,
                'message' => 'Tambahkan minimal satu Rencana Aksi sebelum menyimpan Plan aktif.',
            ], 422);
        }

        $userIdHeader = $request->header('X-User-Id');
        $createdBy = $request->input('created_by') ?? ($userIdHeader ? (int) $userIdHeader : null);
        $createdByName = trim((string) $request->input('created_by_name', ''));

        $portalSnapshot = $request->input('portal_snapshot');
        if (empty($portalSnapshot) && $status === 'active') {
            $portalSnapshot = $this->pdcaAi->collectPortalDataSnapshot('all')['summary'];
        }

        $project = DB::transaction(function () use (
            $request,
            $problem,
            $status,
            $actionPlans,
            $createdBy,
            $createdByName,
            $portalSnapshot
        ) {
            $code = $this->generateUniqueCode();

            $project = PdcaProject::create([
                'code' => $code,
                'parent_project_id' => $request->input('parent_project_id') ? (int) $request->input('parent_project_id') : null,
                'cycle_number' => max(1, (int) $request->input('cycle_number', 1)),
                'category' => $request->input('category') ? trim((string) $request->input('category')) : 'Operasional Dealer',
                'problem' => $problem,
                'context' => $request->input('context'),
                'is_problem_clear' => (bool) $request->input('is_problem_clear', false),
                'current_step' => max(1, min(3, (int) $request->input('current_step', 1))),
                'clarification_chat' => is_array($request->input('clarification_chat')) ? $request->input('clarification_chat') : [],
                'why_nodes' => is_array($request->input('why_nodes')) ? $request->input('why_nodes') : [],
                'rca_result' => $request->input('rca_result'),
                'parameters' => is_array($request->input('parameters')) ? $request->input('parameters') : [],
                'suggested_params' => is_array($request->input('suggested_params')) ? $request->input('suggested_params') : [],
                'suggested_plans' => is_array($request->input('suggested_plans')) ? $request->input('suggested_plans') : [],
                'has_fetched_suggestions' => (bool) $request->input('has_fetched_suggestions', false),
                'portal_snapshot' => is_array($portalSnapshot) ? $portalSnapshot : null,
                'status' => $status,
                'created_by' => $createdBy,
                'created_by_name' => $createdByName !== '' ? $createdByName : null,
            ]);

            if (is_array($actionPlans)) {
                $this->syncActionPlans($project, $actionPlans);
            }

            return $project->load('actionPlans');
        });

        return response()->json([
            'success' => true,
            'message' => $status === 'draft' ? 'Draft PDCA berhasil disimpan.' : 'Rencana PDCA berhasil disimpan ke database.',
            'data' => $project,
        ], 201);
    }

    /**
     * Update an existing PDCA project (draft edits, promoting draft to active, etc.).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $project = PdcaProject::find($id);
        if (!$project) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA tidak ditemukan.',
            ], 404);
        }

        $nextStatus = $request->input('status', $project->status);
        $actionPlans = $request->input('action_plans');

        if ($nextStatus === 'active' && is_array($actionPlans) && count($actionPlans) === 0) {
            return response()->json([
                'success' => false,
                'message' => 'Tambahkan minimal satu Rencana Aksi sebelum menyimpan Plan aktif.',
            ], 422);
        }

        $updated = DB::transaction(function () use ($request, $project, $nextStatus, $actionPlans) {
            $fields = [
                'category',
                'problem',
                'context',
                'is_problem_clear',
                'current_step',
                'clarification_chat',
                'why_nodes',
                'rca_result',
                'parameters',
                'suggested_params',
                'suggested_plans',
                'has_fetched_suggestions',
                'portal_snapshot',
            ];

            foreach ($fields as $field) {
                if ($request->has($field)) {
                    $project->{$field} = $request->input($field);
                }
            }

            if (in_array($nextStatus, ['draft', 'active', 'completed'], true)) {
                $project->status = $nextStatus;
            }

            if ($project->status === 'active' && empty($project->portal_snapshot)) {
                $project->portal_snapshot = $this->pdcaAi->collectPortalDataSnapshot('all')['summary'];
            }

            $project->save();

            if (is_array($actionPlans)) {
                $this->syncActionPlans($project, $actionPlans);
            }

            return $project->load('actionPlans');
        });

        return response()->json([
            'success' => true,
            'message' => 'Proyek PDCA berhasil diperbarui.',
            'data' => $updated,
        ]);
    }

    /**
     * Delete a PDCA project (cascades to action plans).
     */
    public function destroy(int $id): JsonResponse
    {
        $project = PdcaProject::find($id);
        if (!$project) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA tidak ditemukan.',
            ], 404);
        }

        $project->delete();

        return response()->json([
            'success' => true,
            'message' => 'Proyek PDCA berhasil dihapus.',
        ]);
    }

    /**
     * Update status & field evaluation for a single action plan item in Tracker.
     */
    public function updateAction(Request $request, int $projectId, int $actionId): JsonResponse
    {
        $project = PdcaProject::find($projectId);
        if (!$project) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA tidak ditemukan.',
            ], 404);
        }

        if ($project->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'Siklus PDCA yang sudah selesai tidak dapat diubah lagi.',
            ], 422);
        }

        $action = PdcaActionPlan::where('pdca_project_id', $projectId)
            ->where('id', $actionId)
            ->first();

        if (!$action) {
            return response()->json([
                'success' => false,
                'message' => 'Rencana aksi tidak ditemukan.',
            ], 404);
        }

        $status = trim((string) $request->input('status', 'done'));
        if (!in_array($status, ['pending', 'done'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Status aksi tidak valid.',
            ], 422);
        }

        $evaluation = trim((string) $request->input('evaluation', ''));
        if ($status === 'done' && $evaluation === '') {
            return response()->json([
                'success' => false,
                'message' => 'Evaluasi hasil pelaksanaan wajib diisi sebelum menandai selesai.',
            ], 422);
        }

        $action->status = $status;
        $action->evaluation = $status === 'done' ? $evaluation : ($request->has('evaluation') ? $evaluation : '');
        $action->completed_at = $status === 'done' ? now() : null;
        $action->save();

        $project->load('actionPlans');

        return response()->json([
            'success' => true,
            'message' => $status === 'done' ? 'Rencana aksi ditandai selesai.' : 'Rencana aksi dikembalikan ke pending.',
            'data' => $project,
        ]);
    }

    /**
     * Generate Final AI Evaluation & mark cycle as completed.
     */
    public function evaluate(int $id): JsonResponse
    {
        $project = PdcaProject::with('actionPlans')->find($id);
        if (!$project) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA tidak ditemukan.',
            ], 404);
        }

        if ($project->actionPlans->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Proyek PDCA belum memiliki rencana aksi.',
            ], 422);
        }

        $hasPending = $project->actionPlans->contains(fn ($a) => $a->status !== 'done');
        if ($hasPending) {
            return response()->json([
                'success' => false,
                'message' => 'Selesaikan seluruh rencana aksi terlebih dahulu sebelum generate evaluasi akhir.',
            ], 422);
        }

        $actionsPayload = $project->actionPlans->map(fn ($a) => [
            'goal' => $a->goal,
            'pic' => $a->pic,
            'deadline' => $a->deadline ? $a->deadline->format('Y-m-d') : '-',
            'status' => $a->status,
            'evaluation' => $a->evaluation,
        ])->all();

        $evaluation = $this->pdcaAi->generateFinalEvaluation(
            (string) $project->problem,
            (string) ($project->context ?? ''),
            (string) ($project->rca_result ?? ''),
            is_array($project->parameters) ? $project->parameters : [],
            $actionsPayload
        );

        $project->ai_evaluation = $evaluation;
        $project->status = 'completed';
        $project->completed_at = now();
        $project->save();

        $project->load('actionPlans');

        return response()->json([
            'success' => true,
            'message' => 'Evaluasi akhir PDCA berhasil dibuat.',
            'data' => $project,
        ]);
    }

    private function syncActionPlans(PdcaProject $project, array $items): void
    {
        PdcaActionPlan::where('pdca_project_id', $project->id)->delete();

        $order = 1;
        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }
            $goal = trim((string) ($item['goal'] ?? ''));
            if ($goal === '') {
                continue;
            }

            $deadline = !empty($item['deadline']) ? substr((string) $item['deadline'], 0, 10) : null;
            $status = in_array($item['status'] ?? '', ['pending', 'done'], true) ? $item['status'] : 'pending';

            PdcaActionPlan::create([
                'pdca_project_id' => $project->id,
                'goal' => $goal,
                'pic' => !empty($item['pic']) ? trim((string) $item['pic']) : null,
                'deadline' => $deadline,
                'status' => $status,
                'evaluation' => !empty($item['evaluation']) ? trim((string) $item['evaluation']) : null,
                'completed_at' => $status === 'done' ? now() : null,
                'sort_order' => $order++,
            ]);
        }
    }

    private function generateUniqueCode(): string
    {
        $prefix = 'PDCA-' . Carbon::now('Asia/Jakarta')->format('Ym') . '-';
        $latest = PdcaProject::where('code', 'like', "{$prefix}%")
            ->orderByDesc('code')
            ->lockForUpdate()
            ->value('code');

        $nextSeq = 1;
        if ($latest && preg_match('/-(\d+)$/', $latest, $m)) {
            $nextSeq = ((int) $m[1]) + 1;
        }

        return sprintf('%s%03d', $prefix, $nextSeq);
    }
}
