/**
 * ==========================================================================
 * KRUSKAL RUSH - 메인 스크립트 (script.js)
 * 수학축전용 크루스칼 알고리즘 인터랙티브 게임
 * 
 * [주요 구현 기능]
 * 1. Disjoint-Set (Union-Find) 자료구조 (Path Compression & Union by Rank)
 * 2. Kruskal 알고리즘 기반 최소 신장 트리(MST) 최적해 계산
 * 3. BFS 기반 실시간 사이클 감지 및 루프 간선 경로 추적
 * 4. 랜덤 연결 그래프 생성기 (5, 7, 9 정점 / 가중치 1~20)
 * 5. Web Audio API 기반 오프라인 사운드 신디사이저
 * 6. 튜토리얼(단계별 미션 및 원리 발견) & 챌린지(타임어택, 스코어링) 시스템
 * ==========================================================================
 */

/* ==========================================================================
   1. 게임 설정 상수 (점수 및 규칙 튜닝)
   ========================================================================== */
const CONFIG = {
  // 기본 점수
  BASE_SCORE: 1000,
  // MST 최적해 완벽 달성 보너스
  MST_SUCCESS_BONUS: 500,
  // 사이클 시도 0회 보너스 (노 루프 클린 보너스)
  NO_CYCLE_BONUS: 300,
  // 30초 이내 완료 최대 타임 보너스
  TIME_BONUS_MAX: 300,
  // 사이클(루프) 시도 시 감점 (1회당)
  MISTAKE_PENALTY: 100,
  // 최적 비용 초과 시 1당 감점
  COST_OVER_PENALTY: 25,

  // 난이도별 정점 수 및 간선 밀도
  DIFFICULTY: {
    BASIC: { nodeCount: 5, extraEdges: 3, label: 'BASIC (5정점)' },
    NORMAL: { nodeCount: 7, extraEdges: 5, label: 'NORMAL (7정점)' },
    EXPERT: { nodeCount: 9, extraEdges: 8, label: 'EXPERT (9정점)' }
  }
};

/* ==========================================================================
   2. Web Audio API 효과음 신디사이저 (외부 오디오 파일 없이 순수 JS 생성)
   ========================================================================== */
class SoundSynthesizer {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
  }

  // 사용자 첫 인터랙션 시 AudioContext 초기화 (브라우저 정책 준수)
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
  }

  // 간선 선택 시 (맑은 실로폰 느낌의 톤)
  playSelect(pitch = 523.25) { // C5
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.12);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.2);
    } catch (e) {}
  }

  // 간선 해제 시 (낮은 톡 소리)
  playDeselect() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.1);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.1);
    } catch (e) {}
  }

  // 사이클 발생 경고음 (🚨 Loop Alert 저음 버저)
  playCycleAlert() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(80, now + 0.35);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {}
  }

  // 미션 성공 / MST 완성 팡파르 (화음 징글)
  playFanfare() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const now = this.ctx.currentTime + (idx * 0.08);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.45);
      });
    } catch (e) {}
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }
}

const Sound = new SoundSynthesizer();

/* ==========================================================================
   3. Disjoint-Set (Union-Find) 자료구조 구현
   경로 압축(Path Compression) 및 랭크 기반 합치기(Union by Rank) 적용
   ========================================================================== */
class DisjointSet {
  constructor(size) {
    // parent[i]: 정점 i의 부모 노드 번호
    this.parent = new Array(size);
    // rank[i]: 트리의 대략적인 높이 (트리가 한쪽으로 치우치지 않게 균형 유지)
    this.rank = new Array(size).fill(0);

    for (let i = 0; i < size; i++) {
      this.parent[i] = i; // 초기에는 자기 자신이 대표(루트)
    }
  }

  // 경로 압축(Path Compression)을 사용한 find 연산
  find(x) {
    if (this.parent[x] !== x) {
      this.parent[x] = this.find(this.parent[x]); // 루트 노드를 직접 가리키도록 갱신
    }
    return this.parent[x];
  }

  // 랭크 기반 합치기(Union by Rank)를 사용한 union 연산
  union(x, y) {
    const rootX = this.find(x);
    const rootY = this.find(y);

    if (rootX === rootY) {
      return false; // 이미 같은 집합 (사이클 발생 조건)
    }

    if (this.rank[rootX] < this.rank[rootY]) {
      this.parent[rootX] = rootY;
    } else if (this.rank[rootX] > this.rank[rootY]) {
      this.parent[rootY] = rootX;
    } else {
      this.parent[rootY] = rootX;
      this.rank[rootX]++;
    }
    return true;
  }

  // 두 노드가 같은 집합에 속해 있는지 확인
  connected(x, y) {
    return this.find(x) === this.find(y);
  }
}

/* ==========================================================================
   4. 그래프 알고리즘 핵심 엔진 (Kruskal MST & 사이클 탐색)
   ========================================================================== */
const GraphEngine = {
  /**
   * Kruskal 알고리즘으로 주어진 그래프의 최소 신장 트리(MST) 계산
   * @param {Array} nodes - 정점 배열 [{id, label, x, y}, ...]
   * @param {Array} edges - 간선 배열 [{id, u, v, weight}, ...]
   * @returns {Object} { mstEdges: Set, totalCost: number, isComplete: boolean }
   */
  computeKruskalMST(nodes, edges) {
    // 1. 간선들을 가중치 오름차순으로 정렬
    const sortedEdges = [...edges].sort((a, b) => a.weight - b.weight);
    const ds = new DisjointSet(nodes.length);
    const mstEdgeSet = new Set();
    let totalCost = 0;

    // 2. 가장 작은 간선부터 순회하며 사이클이 안 생기면 선택
    for (const edge of sortedEdges) {
      if (!ds.connected(edge.u, edge.v)) {
        ds.union(edge.u, edge.v);
        mstEdgeSet.add(edge.id);
        totalCost += edge.weight;

        // 간선 n-1개를 모으면 트리 완성
        if (mstEdgeSet.size === nodes.length - 1) {
          break;
        }
      }
    }

    return {
      mstEdges: mstEdgeSet,
      totalCost: totalCost,
      isComplete: mstEdgeSet.size === nodes.length - 1
    };
  },

  /**
   * BFS를 활용하여 현재 선택된 간선들 사이에서 새 간선(newEdge) 추가 시
   * 발생하는 사이클(루프)의 간선 ID 배열을 정확히 추적
   */
  findCycleEdges(nodes, selectedEdgesList, newEdge) {
    // 선택된 간선들로 인접 리스트 생성
    const adj = Array.from({ length: nodes.length }, () => []);
    for (const edge of selectedEdgesList) {
      adj[edge.u].push({ neighbor: edge.v, edgeId: edge.id });
      adj[edge.v].push({ neighbor: edge.u, edgeId: edge.id });
    }

    // newEdge.u에서 newEdge.v까지의 단순 경로 BFS 탐색
    const queue = [newEdge.u];
    const visited = new Set([newEdge.u]);
    // parentInfo: { [nodeId]: { prevNode, edgeId } }
    const parentInfo = {};

    let pathFound = false;
    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === newEdge.v) {
        pathFound = true;
        break;
      }

      for (const { neighbor, edgeId } of adj[curr]) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          parentInfo[neighbor] = { prevNode: curr, edgeId: edgeId };
          queue.push(neighbor);
        }
      }
    }

    if (!pathFound) return null; // 사이클 없음

    // 경로 역추적하여 사이클을 형성하는 모든 간선 ID 수집
    const cycleEdgeIds = [newEdge.id];
    let currNode = newEdge.v;
    while (currNode !== newEdge.u) {
      const step = parentInfo[currNode];
      cycleEdgeIds.push(step.edgeId);
      currNode = step.prevNode;
    }

    return cycleEdgeIds;
  },

  /**
   * 현재 선택된 간선들을 바탕으로 그래프의 연결 상태 판정
   */
  checkConnectivity(nodes, selectedEdgesList) {
    const ds = new DisjointSet(nodes.length);
    for (const edge of selectedEdgesList) {
      ds.union(edge.u, edge.v);
    }

    // 대표 루트 노드 개수 세기 (컴포넌트 수)
    const roots = new Set();
    for (let i = 0; i < nodes.length; i++) {
      roots.add(ds.find(i));
    }

    const componentCount = roots.size;
    const isConnected = componentCount === 1;

    return {
      componentCount,
      isConnected
    };
  }
};

/* ==========================================================================
   5. 그래프 생성기 (고정 튜토리얼 맵 & 동적 챌린지 맵)
   ========================================================================== */
const GraphGenerator = {
  // 도시 라벨 (A, B, C, D, E, F, G, H, I)
  CITY_LABELS: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],

  /**
   * 튜토리얼용 고정 5정점 그래프 (교육적으로 최적화된 비용 배치)
   */
  generateTutorialGraph() {
    const nodes = [
      { id: 0, label: 'A', x: 400, y: 90 },
      { id: 1, label: 'B', x: 640, y: 220 },
      { id: 2, label: 'C', x: 550, y: 460 },
      { id: 3, label: 'D', x: 250, y: 460 },
      { id: 4, label: 'E', x: 160, y: 220 }
    ];

    const edges = [
      { id: 'e0-1', u: 0, v: 1, weight: 6 },
      { id: 'e1-2', u: 1, v: 2, weight: 2 },
      { id: 'e2-3', u: 2, v: 3, weight: 3 },
      { id: 'e3-4', u: 3, v: 4, weight: 1 },
      { id: 'e4-0', u: 4, v: 0, weight: 5 },
      { id: 'e0-2', u: 0, v: 2, weight: 8 },
      { id: 'e1-3', u: 1, v: 3, weight: 4 },
      { id: 'e2-4', u: 2, v: 4, weight: 7 }
    ];

    return { nodes, edges };
  },

  /**
   * 챌린지용 무작위 연결 그래프 생성기
   * - 항상 연결 그래프(Connected Graph) 보장
   * - 정점들이 겹치지 않고 미려하게 원형 배치
   * - 가중치 1~20 랜덤 분배 (EXPERT에서는 동일 가중치 허용)
   */
  generateChallengeGraph(difficultyKey = 'BASIC') {
    const config = CONFIG.DIFFICULTY[difficultyKey] || CONFIG.DIFFICULTY.BASIC;
    const n = config.nodeCount;
    const extraCount = config.extraEdges;

    // 1. 노드 원형 배치 (캔버스 크기 800x560 기준)
    const centerX = 400;
    const centerY = 280;
    const radiusX = n <= 5 ? 240 : 270;
    const radiusY = n <= 5 ? 180 : 200;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const angle = (i * 2 * Math.PI / n) - (Math.PI / 2); // 12시 방향부터 시계방향
      // 약간의 유기적 흔들림(jitter) 추가하여 기하학적 재미 부여
      const jitter = (Math.random() - 0.5) * 16;
      const x = Math.round(centerX + (radiusX + jitter) * Math.cos(angle));
      const y = Math.round(centerY + (radiusY + jitter) * Math.sin(angle));

      nodes.push({
        id: i,
        label: this.CITY_LABELS[i],
        x,
        y
      });
    }

    // 2. 가중치 풀 생성 (1~20)
    let weightPool = [];
    for (let w = 1; w <= 20; w++) weightPool.push(w);
    // 셔플
    weightPool.sort(() => Math.random() - 0.5);

    // 3. 반드시 연결된 스패닝 백본(Spanning Backbone) 생성
    const edges = [];
    const edgeKeySet = new Set();

    const addEdge = (u, v) => {
      const minU = Math.min(u, v);
      const maxV = Math.max(u, v);
      const key = `${minU}-${maxV}`;
      if (edgeKeySet.has(key) || minU === maxV) return false;

      edgeKeySet.add(key);
      let weight;
      if (difficultyKey === 'EXPERT') {
        // EXPERT는 1~18 무작위 (중복 가중치 자연 발생)
        weight = Math.floor(Math.random() * 18) + 1;
      } else {
        // BASIC, NORMAL은 고유한 가중치 우선 할당
        weight = weightPool.pop() || Math.floor(Math.random() * 20) + 1;
      }

      edges.push({
        id: `e${minU}-${maxV}`,
        u: minU,
        v: maxV,
        weight: weight
      });
      return true;
    };

    // 무작위 순서로 연결하여 기본 트리 구조 형성 (연결성 100% 보장)
    const shuffledNodes = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
    for (let i = 0; i < n - 1; i++) {
      addEdge(shuffledNodes[i], shuffledNodes[i + 1]);
    }

    // 인접한 원형 둘레 간선도 연결성 보강
    for (let i = 0; i < n; i++) {
      addEdge(i, (i + 1) % n);
    }

    // 4. 추가 교차 간선 생성 (너무 복잡하게 얽히지 않도록 적절히 추가)
    let attempts = 0;
    while (edges.length < n + extraCount && attempts < 100) {
      attempts++;
      const u = Math.floor(Math.random() * n);
      const v = Math.floor(Math.random() * n);
      if (u !== v) {
        addEdge(u, v);
      }
    }

    return { nodes, edges };
  }
};

/* ==========================================================================
   6. 게임 매니저 (상태 관리, 이벤트 리스너, 렌더링)
   ========================================================================== */
class KruskalRushApp {
  constructor() {
    // 상태 변수
    this.mode = 'TUTORIAL'; // 'TUTORIAL' | 'CHALLENGE'
    this.difficulty = 'BASIC';
    this.tutorialStep = 1; // 1: 연결하기, 2: 비용 줄이기, 3: 크루스칼 발견

    this.nodes = [];
    this.edges = [];
    this.selectedEdgeIds = new Set();
    this.undoStack = []; // [{ type: 'toggle', edgeId }]
    this.optimalMST = null;

    this.mistakesCount = 0;
    this.startTime = null;
    this.timerInterval = null;
    this.elapsedSeconds = 0;
    this.isGameActive = false;

    // DOM 요소 캐싱
    this.cacheDOM();
    // 이벤트 바인딩
    this.bindEvents();
  }

  cacheDOM() {
    // 화면 섹션
    this.screenStart = document.getElementById('screen-start');
    this.screenGame = document.getElementById('screen-game');

    // 모달
    this.modalDiscovery = document.getElementById('modal-discovery');
    this.modalResult = document.getElementById('modal-result');
    this.modalRules = document.getElementById('modal-rules');

    // 시작 화면 버튼
    this.btnStartTutorial = document.getElementById('btn-start-tutorial');
    this.btnStartChallenge = document.getElementById('btn-start-challenge');
    this.btnOpenRules = document.getElementById('btn-open-rules');

    // 게임 HUD
    this.btnHome = document.getElementById('btn-home');
    this.currentModeTag = document.getElementById('current-mode-tag');
    this.currentDifficultyTag = document.getElementById('current-difficulty-tag');
    this.hudTimerBox = document.getElementById('hud-timer-box');
    this.statTime = document.getElementById('stat-time');
    this.statCost = document.getElementById('stat-cost');
    this.statEdgesCount = document.getElementById('stat-edges-count');
    this.statEdgesTarget = document.getElementById('stat-edges-target');
    this.statConnectionBadge = document.getElementById('stat-connection-badge');
    this.statConnectionText = document.getElementById('stat-connection-text');
    this.btnSoundToggle = document.getElementById('btn-sound-toggle');
    this.btnHelpModal = document.getElementById('btn-help-modal');

    // 튜토리얼 미션 바
    this.tutorialMissionBar = document.getElementById('tutorial-mission-bar');
    this.tutorialMissionTitle = document.getElementById('tutorial-mission-title');
    this.tutorialMissionDesc = document.getElementById('tutorial-mission-desc');
    this.tutorialNextBtnWrap = document.getElementById('tutorial-next-btn-wrap');
    this.btnTutorialNext = document.getElementById('btn-tutorial-next');

    // SVG 캔버스 레이어
    this.svgEdgesLayer = document.getElementById('svg-edges-layer');
    this.svgNodesLayer = document.getElementById('svg-nodes-layer');
    this.loopAlertToast = document.getElementById('loop-alert-toast');

    // 하단 컨트롤 바
    this.btnUndo = document.getElementById('btn-undo');
    this.btnReset = document.getElementById('btn-reset');
    this.diffSelectorWrap = document.getElementById('difficulty-selector-wrap');
    this.diffButtons = document.querySelectorAll('.diff-btn');
    this.btnSubmit = document.getElementById('btn-submit');

    // 발견 모달 버튼
    this.btnDiscoveryToChallenge = document.getElementById('btn-discovery-to-challenge');

    // 결과 모달 내용 및 버튼
    this.rankIcon = document.getElementById('rank-icon');
    this.rankTitle = document.getElementById('rank-title');
    this.rankSubtitle = document.getElementById('rank-subtitle');
    this.resUserCost = document.getElementById('res-user-cost');
    this.resOptimalCost = document.getElementById('res-optimal-cost');
    this.resTime = document.getElementById('res-time');
    this.resMistakes = document.getElementById('res-mistakes');
    this.resFinalScore = document.getElementById('res-final-score');
    this.btnResultRetry = document.getElementById('btn-result-retry');
    this.btnResultRetryText = document.getElementById('btn-result-retry-text');
    this.btnResultNewProblem = document.getElementById('btn-result-new-problem');
    this.btnResultDiff = document.getElementById('btn-result-diff');
    this.btnResultTheory = document.getElementById('btn-result-theory');

    // 도움말 모달 닫기
    this.btnCloseRules = document.getElementById('btn-close-rules');
    this.btnRulesConfirm = document.getElementById('btn-rules-confirm');
  }

  bindEvents() {
    // 1. 시작 화면 네비게이션
    this.btnStartTutorial.addEventListener('click', () => this.startTutorial());
    this.btnStartChallenge.addEventListener('click', () => this.startChallenge('BASIC'));
    this.btnOpenRules.addEventListener('click', () => this.openRulesModal());

    // 2. 헤더 네비게이션 & 사운드
    this.btnHome.addEventListener('click', () => this.showScreen('start'));
    this.btnSoundToggle.addEventListener('click', () => {
      const muted = Sound.toggleMute();
      this.btnSoundToggle.textContent = muted ? '🔇' : '🔊';
    });
    this.btnHelpModal.addEventListener('click', () => this.openRulesModal());

    // 3. 튜토리얼 다음 버튼
    this.btnTutorialNext.addEventListener('click', () => this.handleTutorialNext());

    // 4. 하단 컨트롤러
    this.btnUndo.addEventListener('click', () => this.undo());
    this.btnReset.addEventListener('click', () => this.resetSelection());
    this.btnSubmit.addEventListener('click', () => this.submitSolution());

    // 난이도 변경 버튼들
    this.diffButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const diff = e.currentTarget.getAttribute('data-diff');
        this.startChallenge(diff);
      });
    });

    // 5. 모달 버튼 이벤트
    this.btnDiscoveryToChallenge.addEventListener('click', () => {
      this.modalDiscovery.classList.add('hidden');
      this.startChallenge('BASIC');
    });

    // 결과 모달: 메인 재도전/새문제 버튼
    this.btnResultRetry.addEventListener('click', () => {
      this.modalResult.classList.add('hidden');
      if (this.mode === 'TUTORIAL') {
        this.startTutorial();
      } else {
        if (this.isLastMSTSuccess) {
          // 최적해 성공 시: 새로운 문제 생성하여 도전
          this.startChallenge(this.difficulty);
        } else {
          // 최적 비용 초과 시: 동일한 문제로 다시 도전
          this.retrySameChallenge();
        }
      }
    });

    // 결과 모달: 오답 시에도 새 문제를 원할 경우 클릭 가능한 버튼
    if (this.btnResultNewProblem) {
      this.btnResultNewProblem.addEventListener('click', () => {
        this.modalResult.classList.add('hidden');
        this.startChallenge(this.difficulty);
      });
    }

    this.btnResultDiff.addEventListener('click', () => {
      this.modalResult.classList.add('hidden');
      const nextDiff = this.difficulty === 'BASIC' ? 'NORMAL' : (this.difficulty === 'NORMAL' ? 'EXPERT' : 'BASIC');
      this.startChallenge(nextDiff);
    });

    this.btnResultTheory.addEventListener('click', () => {
      this.modalResult.classList.add('hidden');
      this.openRulesModal();
    });

    this.btnCloseRules.addEventListener('click', () => this.modalRules.classList.add('hidden'));
    this.btnRulesConfirm.addEventListener('click', () => this.modalRules.classList.add('hidden'));
  }

  showScreen(name) {
    if (name === 'start') {
      this.stopTimer();
      this.screenStart.classList.add('active');
      this.screenStart.classList.remove('hidden');
      this.screenGame.classList.remove('active');
      this.screenGame.classList.add('hidden');
    } else {
      this.screenStart.classList.remove('active');
      this.screenStart.classList.add('hidden');
      this.screenGame.classList.add('active');
      this.screenGame.classList.remove('hidden');
    }
  }

  openRulesModal() {
    this.modalRules.classList.remove('hidden');
  }

  /* ==========================================================================
     게임 모드 초기화 (Tutorial vs Challenge)
     ========================================================================== */
  startTutorial() {
    this.mode = 'TUTORIAL';
    this.tutorialStep = 1;
    this.difficulty = 'BASIC';
    this.showScreen('game');

    this.currentModeTag.textContent = 'TUTORIAL';
    this.currentDifficultyTag.classList.add('hidden');
    this.diffSelectorWrap.classList.add('hidden');
    this.hudTimerBox.classList.add('hidden');
    this.tutorialMissionBar.classList.remove('hidden');

    this.updateTutorialMissionUI();
    const data = GraphGenerator.generateTutorialGraph();
    this.loadGraph(data.nodes, data.edges);
  }

  startChallenge(difficultyKey = 'BASIC') {
    this.mode = 'CHALLENGE';
    this.difficulty = difficultyKey;
    this.showScreen('game');

    this.currentModeTag.textContent = 'CHALLENGE';
    this.currentDifficultyTag.textContent = difficultyKey;
    this.currentDifficultyTag.classList.remove('hidden');
    this.diffSelectorWrap.classList.remove('hidden');
    this.hudTimerBox.classList.remove('hidden');
    this.tutorialMissionBar.classList.add('hidden');

    // 난이도 버튼 active 표시 갱신
    this.diffButtons.forEach(btn => {
      if (btn.getAttribute('data-diff') === difficultyKey) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const data = GraphGenerator.generateChallengeGraph(difficultyKey);
    this.loadGraph(data.nodes, data.edges);
    this.startTimer();
  }

  loadGraph(nodes, edges) {
    this.nodes = nodes;
    this.edges = edges;
    this.selectedEdgeIds.clear();
    this.undoStack = [];
    this.mistakesCount = 0;
    this.isGameActive = true;

    // 최적 MST 계산
    this.optimalMST = GraphEngine.computeKruskalMST(nodes, edges);

    // 목표 간선 수 설정 (n - 1)
    this.statEdgesTarget.textContent = (nodes.length - 1).toString();

    this.renderGraph();
    this.updateHUD();
  }

  /**
   * 오답 시 동일한 문제(그래프)로 다시 도전
   */
  retrySameChallenge() {
    this.selectedEdgeIds.clear();
    this.undoStack = [];
    this.mistakesCount = 0;
    this.isGameActive = true;
    this.updateGraphVisuals();
    this.updateHUD();
    this.startTimer();
  }

  /* ==========================================================================
     타이머 관리
     ========================================================================== */
  startTimer() {
    this.stopTimer();
    this.startTime = Date.now();
    this.elapsedSeconds = 0;
    this.updateTimerDisplay();

    this.timerInterval = setInterval(() => {
      this.elapsedSeconds = Math.floor((Date.now() - this.startTime) / 1000);
      this.updateTimerDisplay();
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  updateTimerDisplay() {
    const mins = Math.floor(this.elapsedSeconds / 60);
    const secs = this.elapsedSeconds % 60;
    this.statTime.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  /* ==========================================================================
     SVG 그래프 렌더링 (간선, 가중치 뱃지, 정점 노드)
     ========================================================================== */
  renderGraph() {
    // 1. 간선 레이어 렌더링
    this.svgEdgesLayer.innerHTML = '';
    for (const edge of this.edges) {
      const uNode = this.nodes[edge.u];
      const vNode = this.nodes[edge.v];

      // 간선 그룹
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'edge-group');
      g.setAttribute('id', `edge-group-${edge.id}`);
      g.setAttribute('data-edge-id', edge.id);

      // 넓은 터치/클릭 감지 투명선 (Hit Area)
      const hitArea = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      hitArea.setAttribute('class', 'edge-hitarea');
      hitArea.setAttribute('x1', uNode.x);
      hitArea.setAttribute('y1', uNode.y);
      hitArea.setAttribute('x2', vNode.x);
      hitArea.setAttribute('y2', vNode.y);

      // 실제 화면에 보이는 도로선
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'edge-line');
      line.setAttribute('x1', uNode.x);
      line.setAttribute('y1', uNode.y);
      line.setAttribute('x2', vNode.x);
      line.setAttribute('y2', vNode.y);

      // 간선 중앙 가중치(비용) 뱃지
      const midX = (uNode.x + vNode.x) / 2;
      const midY = (uNode.y + vNode.y) / 2;

      const badgeRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      badgeRect.setAttribute('class', 'edge-badge-rect');
      badgeRect.setAttribute('x', (midX - 18).toString());
      badgeRect.setAttribute('y', (midY - 13).toString());
      badgeRect.setAttribute('width', '36');
      badgeRect.setAttribute('height', '26');

      const badgeText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      badgeText.setAttribute('class', 'edge-badge-text');
      badgeText.setAttribute('x', midX.toString());
      badgeText.setAttribute('y', midY.toString());
      badgeText.textContent = edge.weight.toString();

      g.appendChild(hitArea);
      g.appendChild(line);
      g.appendChild(badgeRect);
      g.appendChild(badgeText);

      // 클릭 / 터치 이벤트 등록
      g.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleEdgeClick(edge.id);
      });

      this.svgEdgesLayer.appendChild(g);
    }

    // 2. 정점(노드) 레이어 렌더링
    this.svgNodesLayer.innerHTML = '';
    for (const node of this.nodes) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'node-group');
      g.setAttribute('id', `node-group-${node.id}`);

      const outerGlow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      outerGlow.setAttribute('class', 'node-outer-glow');
      outerGlow.setAttribute('cx', node.x);
      outerGlow.setAttribute('cy', node.y);
      outerGlow.setAttribute('r', '26');

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('class', 'node-circle');
      circle.setAttribute('cx', node.x);
      circle.setAttribute('cy', node.y);
      circle.setAttribute('r', '20');

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('class', 'node-text');
      text.setAttribute('x', node.x);
      text.setAttribute('y', node.y);
      text.textContent = node.label;

      g.appendChild(outerGlow);
      g.appendChild(circle);
      g.appendChild(text);

      this.svgNodesLayer.appendChild(g);
    }
  }

  /* ==========================================================================
     간선 클릭 인터랙션 & 사이클 실시간 감지
     ========================================================================== */
  handleEdgeClick(edgeId) {
    if (!this.isGameActive) return;

    const edge = this.edges.find(e => e.id === edgeId);
    if (!edge) return;

    // 이미 선택된 간선이면 -> 선택 해제
    if (this.selectedEdgeIds.has(edgeId)) {
      this.selectedEdgeIds.delete(edgeId);
      this.undoStack.push({ type: 'toggle', edgeId });
      Sound.playDeselect();
      this.updateGraphVisuals();
      this.updateHUD();
      return;
    }

    // 선택되지 않은 간선이면 -> 사이클 검사
    const selectedEdgesList = this.edges.filter(e => this.selectedEdgeIds.has(e.id));
    const cycleEdgeIds = GraphEngine.findCycleEdges(this.nodes, selectedEdgesList, edge);

    if (cycleEdgeIds) {
      // 🚨 사이클 발생! 선택을 막고 빨간색 강조 애니메이션 표시
      this.mistakesCount++;
      Sound.playCycleAlert();
      this.triggerCycleAlert(cycleEdgeIds);
      return;
    }

    // 사이클 없음 -> 정상 선택
    this.selectedEdgeIds.add(edgeId);
    this.undoStack.push({ type: 'toggle', edgeId });
    Sound.playSelect();
    this.updateGraphVisuals();
    this.updateHUD();

    // 튜토리얼 상태 실시간 체크
    if (this.mode === 'TUTORIAL') {
      this.checkTutorialProgress();
    }
  }

  /**
   * 사이클 발생 시 🚨 LOOP ALERT 표시 및 루프 간선 점멸
   */
  triggerCycleAlert(cycleEdgeIds) {
    // 1. 토스트 표시
    this.loopAlertToast.classList.remove('hidden');
    if (this.alertTimeout) clearTimeout(this.alertTimeout);
    this.alertTimeout = setTimeout(() => {
      this.loopAlertToast.classList.add('hidden');
    }, 2200);

    // 2. 사이클에 포함된 모든 간선 빨간색 점멸
    cycleEdgeIds.forEach(id => {
      const g = document.getElementById(`edge-group-${id}`);
      if (g) {
        g.classList.add('cycle-error');
      }
    });

    setTimeout(() => {
      cycleEdgeIds.forEach(id => {
        const g = document.getElementById(`edge-group-${id}`);
        if (g) {
          g.classList.remove('cycle-error');
        }
      });
    }, 1800);
  }

  /* ==========================================================================
     상태 및 UI 업데이트
     ========================================================================== */
  updateGraphVisuals() {
    // 간선 선택 상태 업데이트
    for (const edge of this.edges) {
      const g = document.getElementById(`edge-group-${edge.id}`);
      if (!g) continue;

      if (this.selectedEdgeIds.has(edge.id)) {
        g.classList.add('selected');
      } else {
        g.classList.remove('selected');
      }
    }

    // 노드 연결 상태 시각화
    const selectedEdgesList = this.edges.filter(e => this.selectedEdgeIds.has(e.id));
    const connectivity = GraphEngine.checkConnectivity(this.nodes, selectedEdgesList);

    for (const node of this.nodes) {
      const nodeG = document.getElementById(`node-group-${node.id}`);
      if (nodeG) {
        if (connectivity.isConnected) {
          nodeG.classList.add('connected');
        } else {
          nodeG.classList.remove('connected');
        }
      }
    }
  }

  updateHUD() {
    const selectedEdgesList = this.edges.filter(e => this.selectedEdgeIds.has(e.id));
    
    // 현재 총 비용 계산
    const currentCost = selectedEdgesList.reduce((sum, e) => sum + e.weight, 0);
    this.statCost.textContent = currentCost.toString();

    // 선택 간선 수
    this.statEdgesCount.textContent = this.selectedEdgeIds.size.toString();

    // 연결 상태 판정
    const { isConnected, componentCount } = GraphEngine.checkConnectivity(this.nodes, selectedEdgesList);
    if (isConnected) {
      this.statConnectionBadge.className = 'status-pill status-connected';
      this.statConnectionText.textContent = '모든 도시 연결됨!';
    } else {
      this.statConnectionBadge.className = 'status-pill status-disconnected';
      this.statConnectionText.textContent = `${componentCount}개 그룹 분리됨`;
    }
  }

  /* ==========================================================================
     컨트롤 액션 (Undo & Reset)
     ========================================================================== */
  undo() {
    if (!this.isGameActive || this.undoStack.length === 0) return;

    const action = this.undoStack.pop();
    if (action.type === 'toggle') {
      if (this.selectedEdgeIds.has(action.edgeId)) {
        this.selectedEdgeIds.delete(action.edgeId);
      } else {
        this.selectedEdgeIds.add(action.edgeId);
      }
      Sound.playDeselect();
      this.updateGraphVisuals();
      this.updateHUD();
    }
  }

  resetSelection() {
    if (!this.isGameActive || this.selectedEdgeIds.size === 0) return;

    this.selectedEdgeIds.clear();
    this.undoStack = [];
    Sound.playDeselect();
    this.updateGraphVisuals();
    this.updateHUD();
  }

  /* ==========================================================================
     튜토리얼 미션 제어
     ========================================================================== */
  updateTutorialMissionUI() {
    if (this.tutorialStep === 1) {
      this.tutorialMissionTitle.textContent = 'Mission 1: 모든 도시를 연결하세요!';
      this.tutorialMissionDesc.textContent = '도로(간선)를 자유롭게 클릭하여 5개 도시가 서로 이동할 수 있도록 연결해보세요.';
      this.tutorialNextBtnWrap.classList.add('hidden');
    } else if (this.tutorialStep === 2) {
      this.tutorialMissionTitle.textContent = 'Mission 2: 더 적은 비용으로 연결하세요!';
      this.tutorialMissionDesc.textContent = `현재 최적 비용(${this.optimalMST.totalCost})으로 5개 도시를 완벽하게 연결해보세요!`;
      this.tutorialNextBtnWrap.classList.add('hidden');
    }
  }

  checkTutorialProgress() {
    const selectedEdgesList = this.edges.filter(e => this.selectedEdgeIds.has(e.id));
    const { isConnected } = GraphEngine.checkConnectivity(this.nodes, selectedEdgesList);
    const currentCost = selectedEdgesList.reduce((sum, e) => sum + e.weight, 0);

    if (this.tutorialStep === 1 && isConnected) {
      // 미션 1 달성
      Sound.playFanfare();
      this.tutorialMissionTitle.textContent = '🎉 Mission 1 성공! 모든 도시가 연결되었습니다!';
      this.tutorialMissionDesc.textContent = `선택한 도로 수: ${this.selectedEdgeIds.size}개 (비용: ${currentCost}). 이제 더 적은 비용에 도전해볼까요?`;
      this.tutorialNextBtnWrap.classList.remove('hidden');
    } else if (this.tutorialStep === 2) {
      if (isConnected && currentCost <= this.optimalMST.totalCost) {
        // 미션 2 최적 비용 달성 -> 크루스칼 규칙 발견 모달 호출!
        Sound.playFanfare();
        this.tutorialMissionTitle.textContent = '🎉 Mission 2 완벽 성공! 최소 비용 연결 달성!';
        this.tutorialMissionDesc.textContent = `최적 비용 ${this.optimalMST.totalCost}으로 신장 트리를 완성했습니다!`;
        setTimeout(() => {
          this.openDiscoveryModal();
        }, 600);
      } else if (isConnected && currentCost > this.optimalMST.totalCost) {
        // 연결은 되었으나 비용이 최적인 상태가 아님 -> 교육적 가이드
        this.tutorialMissionTitle.textContent = '💡 모든 도시는 연결되었지만, 더 줄일 수 있어요!';
        this.tutorialMissionDesc.textContent = `현재 비용: ${currentCost} (목표 최적 비용: ${this.optimalMST.totalCost}). 비싼 도로를 빼고 더 싼 도로를 넣어보세요!`;
      }
    }
  }

  handleTutorialNext() {
    if (this.tutorialStep === 1) {
      this.tutorialStep = 2;
      this.resetSelection();
      this.updateTutorialMissionUI();
    }
  }

  openDiscoveryModal() {
    this.modalDiscovery.classList.remove('hidden');
  }

  /* ==========================================================================
     완료 판정 & 채점 시스템 (Challenge Submission)
     ========================================================================== */
  submitSolution() {
    if (!this.isGameActive) return;

    const selectedEdgesList = this.edges.filter(e => this.selectedEdgeIds.has(e.id));
    const { isConnected } = GraphEngine.checkConnectivity(this.nodes, selectedEdgesList);

    // 모든 도시가 연결되지 않은 경우
    if (!isConnected) {
      Sound.playCycleAlert();
      alert('⚠️ 아직 모든 도시가 연결되지 않았습니다! 모든 도시가 서로 왕래할 수 있도록 도로를 연결해주세요.');
      return;
    }

    this.stopTimer();
    this.isGameActive = false;

    const userCost = selectedEdgesList.reduce((sum, e) => sum + e.weight, 0);
    const optimalCost = this.optimalMST.totalCost;
    const isMSTSuccess = userCost === optimalCost;

    // 점수 산출
    let score = CONFIG.BASE_SCORE;

    // 1. MST 성공 보너스
    if (isMSTSuccess) {
      score += CONFIG.MST_SUCCESS_BONUS;
    } else {
      // 최적 비용 초과 시 감점
      const costDiff = userCost - optimalCost;
      score -= costDiff * CONFIG.COST_OVER_PENALTY;
    }

    // 2. 노 사이클 보너스
    if (this.mistakesCount === 0) {
      score += CONFIG.NO_CYCLE_BONUS;
    } else {
      score -= this.mistakesCount * CONFIG.MISTAKE_PENALTY;
    }

    // 3. 시간 보너스 (30초 이내면 최대 300점, 초과 시 점진적 감소)
    const timeSpent = this.elapsedSeconds;
    if (timeSpent <= 30) {
      score += CONFIG.TIME_BONUS_MAX;
    } else {
      const timeBonus = Math.max(0, CONFIG.TIME_BONUS_MAX - (timeSpent - 30) * 10);
      score += timeBonus;
    }

    score = Math.max(0, score); // 최소 0점 보장

    // 등급 판정
    let rank = {
      icon: '🥉',
      title: 'Network Rookie',
      subtitle: `최적 비용(${optimalCost})보다 ${userCost - optimalCost}만큼 더 들었습니다. 동일한 문제로 다시 도전해보세요!`
    };

    if (isMSTSuccess && score >= 1800) {
      rank = {
        icon: '🥇',
        title: 'Kruskal Master',
        subtitle: '완벽한 최소 비용 신장 트리를 찾아낸 알고리즘 마스터! 다음 문제에 도전해보세요.'
      };
    } else if (isMSTSuccess || score >= 1400) {
      rank = {
        icon: '🥈',
        title: isMSTSuccess ? 'Graph Expert' : 'Road Builder',
        subtitle: isMSTSuccess 
          ? '효율적인 최적 도로망을 설계했습니다! 다음 문제에 도전해보세요.'
          : `모든 도시를 연결했으나 최적 비용보다 ${userCost - optimalCost} 초과되었습니다. 같은 문제로 다시 도전해보세요!`
      };
    }

    // 최적해 달성 여부 플래그 저장
    this.isLastMSTSuccess = isMSTSuccess;

    // 결과 모달 버튼 상태 제어 (정답: 새 문제 도전 / 오답: 동일 문제 재도전)
    if (this.btnResultRetryText) {
      if (isMSTSuccess) {
        this.btnResultRetryText.textContent = '✨ 새로운 문제 도전';
        this.btnResultRetry.className = 'btn btn-success btn-lg pulse-btn';
        if (this.btnResultNewProblem) this.btnResultNewProblem.classList.add('hidden');
      } else {
        this.btnResultRetryText.textContent = '🔄 동일 문제 다시 도전';
        this.btnResultRetry.className = 'btn btn-primary btn-lg';
        if (this.btnResultNewProblem) this.btnResultNewProblem.classList.remove('hidden');
      }
    }

    // 결과 모달 UI 반영
    this.rankIcon.textContent = rank.icon;
    this.rankTitle.textContent = rank.title;
    this.rankSubtitle.textContent = rank.subtitle;

    this.resUserCost.textContent = userCost.toString();
    this.resOptimalCost.textContent = optimalCost.toString();
    this.resTime.textContent = `${timeSpent}초`;
    this.resMistakes.textContent = `${this.mistakesCount}회`;
    this.resFinalScore.textContent = score.toLocaleString();

    Sound.playFanfare();
    this.modalResult.classList.remove('hidden');
  }
}

// 브라우저 DOM 로드 시 앱 인스턴스 생성 및 실행
document.addEventListener('DOMContentLoaded', () => {
  window.app = new KruskalRushApp();
});
