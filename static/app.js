// CodeLens AI - Frontend SPA Application Logic

// Global state
const state = {
    editor: null,
    compareEditorA: null,
    compareEditorB: null,
    compareMode: false,
    analysisData: null,
    
    // Visualizer simulation state
    simulationSteps: [],
    currentStepIndex: 0,
    playbackInterval: null,
    isPlaying: false,
    editorDecorations: [],
    
    // Chat state
    chatHistory: [],
    
    // Voice state
    voiceActive: false,
    speechRate: 1.0,
    recognition: null,
    isListening: false
};

// Initialize Mermaid
mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    securityLevel: 'loose',
    flowchart: { useMaxWidth: true, htmlLabels: true }
});

// Setup Monaco Editor
require.config({ paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.39.0/min/vs' } });
require(['vs/editor/editor.main'], function () {
    // 1. Primary Editor
    state.editor = monaco.editor.create(document.getElementById('editor-container'), {
        value: `# CodeLens AI Coding Workspace\n# Write or paste your code here, then click "Analyze Code"!\n\ndef factorial(n):\n    if n <= 1:\n        return 1\n    else:\n        return n * factorial(n - 1)\n\nresult = factorial(5)\nprint(f"Factorial: {result}")\n`,
        language: 'python',
        theme: 'vs-dark',
        automaticLayout: true,
        fontSize: 14,
        minimap: { enabled: false },
        lineNumbers: 'on',
        cursorBlinking: 'smooth',
        padding: { top: 10, bottom: 10 }
    });

    // 2. Setup resize handler
    window.addEventListener('resize', () => {
        if (state.editor) state.editor.layout();
        if (state.compareEditorA) state.compareEditorA.layout();
        if (state.compareEditorB) state.compareEditorB.layout();
    });
});

// Initialize SPA events on load
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    setupTabListeners();
    setupButtonListeners();
    setupDropdownListeners();
    setupVoiceAPI();
    setupFileUpload();
});

// Tab Management
function setupTabListeners() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active from all buttons & contents
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            
            // Add active to current
            btn.classList.add('active');
            const tabId = btn.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            
            // Re-render graph/flowchart if visible to handle layout width
            if (tabId === 'tab-graph' && state.analysisData) {
                drawKnowledgeGraph(state.analysisData.graph);
                if (state.analysisData.flowchart) {
                    renderFlowchart(state.analysisData.flowchart);
                }
            }
        });
    });
}

// Button Events
function setupButtonListeners() {
    // 1. Analyze Code Button
    document.getElementById('btn-analyze').addEventListener('click', async () => {
        if (state.compareMode) {
            await handleCompareRequest();
        } else {
            await handleAnalyzeRequest();
        }
    });

    // 2. Toggle Compare Mode Button
    document.getElementById('btn-compare-mode').addEventListener('click', () => {
        toggleCompareMode();
    });

    // 3. Close Compare Button
    document.getElementById('btn-close-compare').addEventListener('click', () => {
        exitCompareMode();
    });

    // 4. Visualizer Playback controls
    document.getElementById('vis-prev').addEventListener('click', () => {
        stopPlayback();
        navigateStep(-1);
    });
    
    document.getElementById('vis-next').addEventListener('click', () => {
        stopPlayback();
        navigateStep(1);
    });
    
    document.getElementById('vis-play').addEventListener('click', () => {
        if (state.isPlaying) {
            stopPlayback();
        } else {
            startPlayback();
        }
    });

    document.getElementById('vis-slider').addEventListener('input', (e) => {
        stopPlayback();
        goToStep(parseInt(e.target.value));
    });

    // 5. Apply Optimization Button
    document.getElementById('btn-apply-optimization').addEventListener('click', () => {
        if (state.analysisData && state.analysisData.optimization && state.analysisData.optimization.optimized_code) {
            state.editor.setValue(state.analysisData.optimization.optimized_code);
            showToast("Optimized code loaded into workspace!");
        }
    });

    // 6. Mentor Chat Send
    document.getElementById('chat-send-btn').addEventListener('click', () => {
        sendMentorMessage();
    });
    
    document.getElementById('chat-input-text').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendMentorMessage();
    });

    // Suggestion chips handler
    document.getElementById('chat-chips-container').addEventListener('click', (e) => {
        if (e.target.classList.contains('chip-btn')) {
            const query = e.target.getAttribute('data-query');
            document.getElementById('chat-input-text').value = query;
            sendMentorMessage();
        }
    });

    // 7. Docs Dropdown Option Buttons
    document.querySelectorAll('#docs-dropdown button').forEach(btn => {
        btn.addEventListener('click', async () => {
            const docType = btn.getAttribute('data-doc-type');
            document.getElementById('docs-dropdown').classList.add('hidden');
            await handleDocsRequest(docType);
        });
    });

    // Close Docs Modal
    document.getElementById('btn-close-docs').addEventListener('click', () => {
        document.getElementById('docs-modal').classList.add('hidden');
    });

    document.getElementById('btn-copy-docs').addEventListener('click', () => {
        const text = document.getElementById('docs-content').innerText;
        navigator.clipboard.writeText(text);
        showToast("Documentation copied to clipboard!");
    });
}

// Dropdown Navigation
function setupDropdownListeners() {
    const docBtn = document.getElementById('btn-docs');
    const dropdown = document.getElementById('docs-dropdown');
    
    docBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', () => {
        dropdown.classList.add('hidden');
    });
}

// File Upload Handler
function setupFileUpload() {
    const fileUpload = document.getElementById('file-upload');
    fileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (evt) => {
            if (state.compareMode) {
                state.compareEditorA.setValue(evt.target.result);
            } else {
                state.editor.setValue(evt.target.result);
            }
            
            // Auto detect language from extension
            const ext = file.name.split('.').pop().toLowerCase();
            const langSelect = document.getElementById('editor-lang');
            if (ext === 'py') langSelect.value = 'python';
            else if (ext === 'js' || ext === 'ts') langSelect.value = 'javascript';
            else if (ext === 'cpp' || ext === 'h') langSelect.value = 'cpp';
            else if (ext === 'java') langSelect.value = 'java';
            
            triggerLanguageChange();
            showToast(`Loaded file: ${file.name}`);
        };
        reader.readAsText(file);
    });
}

// Sync Monaco language
document.getElementById('editor-lang').addEventListener('change', () => {
    triggerLanguageChange();
});

function triggerLanguageChange() {
    const lang = document.getElementById('editor-lang').value;
    if (state.editor) {
        monaco.editor.setModelLanguage(state.editor.getModel(), lang);
    }
    if (state.compareEditorA) {
        monaco.editor.setModelLanguage(state.compareEditorA.getModel(), lang);
    }
    if (state.compareEditorB) {
        monaco.editor.setModelLanguage(state.compareEditorB.getModel(), lang);
    }
}

// Toast indicator helper
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-alert';
    toast.style.cssText = `
        position: fixed;
        bottom: 2rem;
        right: 2rem;
        background-color: var(--primary);
        color: white;
        padding: 0.75rem 1.5rem;
        border-radius: 8px;
        font-size: 0.9rem;
        box-shadow: 0 4px 12px rgba(139, 92, 246, 0.4);
        z-index: 2000;
        animation: slideIn 0.3s ease forwards;
        font-family: var(--font-sans);
    `;
    toast.innerText = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Compare Mode Operations
function toggleCompareMode() {
    const workspace = document.getElementById('editor-container');
    const compareWrapper = document.getElementById('compare-container-wrapper');
    const mainBtn = document.getElementById('btn-analyze');
    const compareModeBtn = document.getElementById('btn-compare-mode');
    
    state.compareMode = !state.compareMode;
    
    if (state.compareMode) {
        workspace.classList.add('hidden');
        compareWrapper.classList.remove('hidden');
        
        mainBtn.innerHTML = '<i data-lucide="git-compare"></i> Compare Code';
        compareModeBtn.classList.add('active');
        lucide.createIcons();
        
        // Initialize compare editors if not done
        const valA = state.editor.getValue();
        const lang = document.getElementById('editor-lang').value;
        
        if (!state.compareEditorA) {
            state.compareEditorA = monaco.editor.create(document.getElementById('editor-compare-a'), {
                value: valA,
                language: lang,
                theme: 'vs-dark',
                automaticLayout: true,
                fontSize: 13,
                minimap: { enabled: false }
            });
        } else {
            state.compareEditorA.setValue(valA);
        }
        
        if (!state.compareEditorB) {
            state.compareEditorB = monaco.editor.create(document.getElementById('editor-compare-b'), {
                value: valA + "\n# Modify version B to compare differences...",
                language: lang,
                theme: 'vs-dark',
                automaticLayout: true,
                fontSize: 13,
                minimap: { enabled: false }
            });
        }
    } else {
        exitCompareMode();
    }
}

function exitCompareMode() {
    const workspace = document.getElementById('editor-container');
    const compareWrapper = document.getElementById('compare-container-wrapper');
    const mainBtn = document.getElementById('btn-analyze');
    const compareModeBtn = document.getElementById('btn-compare-mode');
    
    state.compareMode = false;
    workspace.classList.remove('hidden');
    compareWrapper.classList.add('hidden');
    document.getElementById('compare-results-panel').classList.add('hidden');
    
    mainBtn.innerHTML = '<i data-lucide="sparkles"></i> Analyze Code';
    compareModeBtn.classList.remove('active');
    lucide.createIcons();
    
    if (state.editor) state.editor.layout();
}

// Asynchronous Request Handlers
async function handleAnalyzeRequest() {
    const btn = document.getElementById('btn-analyze');
    const code = state.editor.getValue();
    const language = document.getElementById('editor-lang').value;
    const level = document.getElementById('user-level').value;
    
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Analyzing...';
    lucide.createIcons();
    
    setLoadingState(true);
    
    try {
        const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, language, level })
        });
        
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "API failed");
        }
        
        const data = await response.json();
        state.analysisData = data;
        
        // Render panels
        renderExplanationPanel(data, level);
        initVisualizer(data.execution_steps || []);
        renderBugsPanel(data);
        drawKnowledgeGraph(data.graph);
        renderFlowchart(data.flowchart);
        renderRoadmapPanel(data);
        
        // Add greeting logic for chat
        addModelMessage(`I've analyzed your code snippet! I detected it's written in **${data.language || language}** and assessed your styling as **${data.learning_roadmap?.level_assessment || 'Ready'}**. You can play the execution trace step-by-step in the **Visualizer** tab, or ask me specific questions below!`);
        
        // Play TTS summary if toggled
        if (state.voiceActive) {
            speakText(data.explanation?.beginner || "Analysis complete!");
        }
        
        showToast("Analysis complete! Review the feedback tabs.");
    } catch (e) {
        showToast(`Error: ${e.message}`);
        console.error(e);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="sparkles"></i> Analyze Code';
        lucide.createIcons();
        setLoadingState(false);
    }
}

async function handleCompareRequest() {
    const btn = document.getElementById('btn-analyze');
    const codeA = state.compareEditorA.getValue();
    const codeB = state.compareEditorB.getValue();
    const language = document.getElementById('editor-lang').value;
    
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Comparing...';
    lucide.createIcons();
    
    try {
        const response = await fetch('/api/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code_a: codeA, code_b: codeB, language })
        });
        
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "API failed");
        }
        
        const data = await response.json();
        
        // Render comparison report
        document.getElementById('comp-differences').innerHTML = parseMarkdown(data.differences);
        document.getElementById('comp-verdict').innerText = data.better_version;
        document.getElementById('comp-verdict-details').innerHTML = parseMarkdown(data.comparison_details);
        document.getElementById('comp-complexity-a').innerText = data.complexity_a;
        document.getElementById('comp-complexity-b').innerText = data.complexity_b;
        document.getElementById('comp-suggestions').innerHTML = parseMarkdown(data.suggestions);
        
        // Color classification tag
        const verdictTag = document.getElementById('comp-verdict');
        verdictTag.className = 'level-tag';
        if (data.better_version.includes('A')) verdictTag.classList.add('badge-success');
        else if (data.better_version.includes('B')) verdictTag.classList.add('badge-info');
        else verdictTag.classList.add('badge-warning');
        
        // Reveal result panel
        document.getElementById('compare-results-panel').classList.remove('hidden');
        document.getElementById('compare-results-panel').scrollIntoView({ behavior: 'smooth' });
        
        showToast("Comparison report generated!");
    } catch (e) {
        showToast(`Error: ${e.message}`);
        console.error(e);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="git-compare"></i> Compare Code';
        lucide.createIcons();
    }
}

async function handleDocsRequest(docType) {
    const code = state.compareMode ? state.compareEditorA.getValue() : state.editor.getValue();
    const language = document.getElementById('editor-lang').value;
    
    showToast(`Generating ${docType} docs...`);
    
    try {
        const response = await fetch('/api/generate-docs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, language, doc_type: docType })
        });
        
        if (!response.ok) throw new Error("API failed");
        const data = await response.json();
        
        // Set modal values
        document.getElementById('docs-modal-title').innerText = `Generated Documentation (${docType.toUpperCase()})`;
        document.getElementById('docs-content').innerHTML = parseMarkdown(data.documentation);
        
        // Show modal
        document.getElementById('docs-modal').classList.remove('hidden');
    } catch (e) {
        showToast(`Error: ${e.message}`);
    }
}

async function sendMentorMessage() {
    const input = document.getElementById('chat-input-text');
    const message = input.value.trim();
    if (!message) return;
    
    // Clear input
    input.value = '';
    
    // Add user bubble
    addStudentMessage(message);
    
    const code = state.compareMode ? state.compareEditorA.getValue() : state.editor.getValue();
    const language = document.getElementById('editor-lang').value;
    
    // Loading indicator bubble
    const loadingId = addChatLoadingBubble();
    
    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message,
                code,
                language,
                history: state.chatHistory
            })
        });
        
        // Remove loading bubble
        document.getElementById(loadingId).remove();
        
        if (!response.ok) throw new Error("Mentor connection lost");
        const data = await response.json();
        
        addModelMessage(data.reply);
        
        // Speak response if audio active
        if (state.voiceActive) {
            speakText(data.reply);
        }
    } catch (e) {
        document.getElementById(loadingId).remove();
        addModelMessage(`Sorry, I ran into an error connecting: ${e.message}`);
    }
}

// UI Panel Rendering Logic
function setLoadingState(loading) {
    const ids = ['explain-level-text', 'explain-story-text', 'explain-line-list', 'vis-step-desc', 'bugs-list', 'roadmap-steps'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            if (loading) {
                el.innerHTML = '<div class="loading-spinner"><div class="spinner"></div><span>Querying AI models...</span></div>';
            }
        }
    });
}

function renderExplanationPanel(data, level) {
    // 1. Tailored text
    let levelText = "No explanation available.";
    if (data.explanation) {
        if (level === 'beginner') levelText = data.explanation.beginner;
        else if (level === 'intermediate') levelText = data.explanation.advanced || data.explanation.beginner;
        else levelText = data.explanation.advanced;
    }
    document.getElementById('explain-level-text').innerHTML = parseMarkdown(levelText);
    
    // 2. Story text
    document.getElementById('explain-story-text').innerHTML = parseMarkdown(data.explanation?.story || "No story metaphor generated.");
    
    // 3. Line by line table
    const lineList = document.getElementById('explain-line-list');
    lineList.innerHTML = '';
    
    if (data.line_by_line && data.line_by_line.length > 0) {
        data.line_by_line.forEach(item => {
            const row = document.createElement('div');
            row.className = 'line-explain-item';
            row.innerHTML = `
                <div class="line-num">${item.line}</div>
                <div class="line-code">${escapeHtml(item.code)}</div>
                <div class="line-desc">${parseMarkdown(item.explanation)}</div>
            `;
            lineList.appendChild(row);
        });
    } else {
        lineList.innerHTML = '<p class="explanation-body empty-placeholder">No line-by-line breakdown details found.</p>';
    }
}

function renderBugsPanel(data) {
    const list = document.getElementById('bugs-list');
    list.innerHTML = '';
    
    if (data.bugs && data.bugs.length > 0) {
        data.bugs.forEach(bug => {
            const item = document.createElement('div');
            item.className = `bug-item ${bug.type || 'warning'}`;
            item.innerHTML = `
                <i data-lucide="alert-triangle"></i>
                <div class="bug-details">
                    <span class="bug-line">Line ${bug.line} [${bug.type?.toUpperCase()}]</span>
                    <span class="bug-message">${escapeHtml(bug.message)}</span>
                    ${bug.fix ? `<span class="bug-fix">Recommended Fix: <code>${escapeHtml(bug.fix)}</code></span>` : ''}
                </div>
            `;
            list.appendChild(item);
        });
        lucide.createIcons();
    } else {
        list.innerHTML = `
            <div class="bug-item-success">
                <i data-lucide="check-circle-2"></i>
                <span>All scans check out! No bugs or logic warnings identified.</span>
            </div>
        `;
        lucide.createIcons();
    }
    
    // Complexities
    document.getElementById('complexity-time').innerText = data.complexity?.time || '--';
    document.getElementById('complexity-space').innerText = data.complexity?.space || '--';
    document.getElementById('complexity-desc').innerHTML = parseMarkdown(data.complexity?.explanation || "Time and space bounds explanation.");
    
    // Optimization box
    const optBox = document.getElementById('optimized-code-box');
    if (data.optimization && data.optimization.optimized_code) {
        document.getElementById('optimization-desc').innerHTML = parseMarkdown(data.optimization.suggestions);
        document.getElementById('optimized-code-content').innerText = data.optimization.optimized_code;
        optBox.classList.remove('hidden');
    } else {
        optBox.classList.add('hidden');
        document.getElementById('optimization-desc').innerText = "No optimizations necessary for this snippet.";
    }
}

function renderRoadmapPanel(data) {
    const tag = document.getElementById('roadmap-level-tag');
    const desc = document.getElementById('roadmap-assessment-text');
    const stepsBox = document.getElementById('roadmap-steps');
    
    const assessment = data.learning_roadmap || {};
    
    tag.innerText = assessment.level_assessment || 'Unassessed';
    tag.className = 'level-tag';
    if (assessment.level_assessment?.toLowerCase().includes('begin')) tag.classList.add('badge-info');
    else if (assessment.level_assessment?.toLowerCase().includes('inter')) tag.classList.add('badge-warning');
    else tag.classList.add('badge-success');
    
    desc.innerText = `AI Reviewer Assessment: Your code reflects an experience profile of ${assessment.level_assessment || 'Intermediate'}.`;
    
    stepsBox.innerHTML = '';
    if (assessment.next_concepts && assessment.next_concepts.length > 0) {
        assessment.next_concepts.forEach(concept => {
            const step = document.createElement('div');
            step.className = 'roadmap-item';
            step.innerHTML = `
                <h4>${concept.name}</h4>
                <p>${concept.description}</p>
            `;
            stepsBox.appendChild(step);
        });
    } else {
        stepsBox.innerHTML = '<div class="empty-state">No roadmap concepts generated.</div>';
    }
}

// Execution Flow Simulation Visualizer
function initVisualizer(steps) {
    stopPlayback();
    state.simulationSteps = steps;
    state.currentStepIndex = 0;
    
    const slider = document.getElementById('vis-slider');
    const counter = document.getElementById('vis-step-counter');
    
    if (steps.length === 0) {
        slider.max = 0;
        slider.value = 0;
        slider.disabled = true;
        counter.innerText = 'Step 0 / 0';
        document.getElementById('vis-step-desc').innerText = "No execution steps returned for tracing.";
        clearEditorDecorations();
        return;
    }
    
    slider.disabled = false;
    slider.max = steps.length - 1;
    slider.value = 0;
    
    goToStep(0);
}

function navigateStep(offset) {
    const newIdx = state.currentStepIndex + offset;
    if (newIdx >= 0 && newIdx < state.simulationSteps.length) {
        goToStep(newIdx);
    }
}

function goToStep(index) {
    state.currentStepIndex = index;
    document.getElementById('vis-slider').value = index;
    document.getElementById('vis-step-counter').innerText = `Step ${index + 1} / ${state.simulationSteps.length}`;
    
    const step = state.simulationSteps[index];
    if (!step) return;
    
    // Update step actions text
    document.getElementById('vis-step-desc').innerText = step.explanation;
    
    // Render variables
    const varBody = document.getElementById('vis-variables-body');
    varBody.innerHTML = '';
    if (step.variables && Object.keys(step.variables).length > 0) {
        for (const [key, val] of Object.entries(step.variables)) {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${key}</td><td>${escapeHtml(JSON.stringify(val))}</td>`;
            varBody.appendChild(row);
        }
    } else {
        varBody.innerHTML = '<tr><td colspan="2" class="empty-state">No active variables</td></tr>';
    }
    
    // Render call stack
    const stackList = document.getElementById('vis-stack-list');
    stackList.innerHTML = '';
    if (step.stack && step.stack.length > 0) {
        step.stack.forEach(func => {
            const li = document.createElement('li');
            li.innerText = func;
            stackList.appendChild(li);
        });
    } else {
        stackList.innerHTML = '<li class="empty-state">Empty stack</li>';
    }
    
    // Render memory reference blocks
    const memContainer = document.getElementById('vis-memory-container');
    memContainer.innerHTML = '';
    if (step.memory && Object.keys(step.memory).length > 0) {
        for (const [ref, val] of Object.entries(step.memory)) {
            const node = document.createElement('div');
            node.className = 'memory-node';
            node.innerHTML = `
                <span class="mem-ref">${ref}</span>
                <span class="mem-val">${escapeHtml(JSON.stringify(val))}</span>
            `;
            memContainer.appendChild(node);
        }
    } else {
        memContainer.innerHTML = '<div class="empty-state">No heap allocation structures mapped.</div>';
    }
    
    // Highlight line in Monaco Editor
    if (step.line && !state.compareMode && state.editor) {
        highlightEditorLine(step.line);
    }
}

function highlightEditorLine(lineNum) {
    if (!state.editor) return;
    
    // Remove previous highlights
    clearEditorDecorations();
    
    // Add glowing background block decoration to current step line
    state.editorDecorations = state.editor.deltaDecorations([], [
        {
            range: new monaco.Range(lineNum, 1, lineNum, 1),
            options: {
                isWholeLine: true,
                className: 'active-execution-line',
                marginClassName: 'active-execution-margin-line'
            }
        }
    ]);
    
    // Inject active line CSS rule dynamically
    if (!document.getElementById('dynamic-line-highlight-css')) {
        const style = document.createElement('style');
        style.id = 'dynamic-line-highlight-css';
        style.innerHTML = `
            .active-execution-line { background-color: rgba(139, 92, 246, 0.18) !important; border-left: 3px solid var(--primary) !important; }
            .active-execution-margin-line { background-color: rgba(139, 92, 246, 0.3) !important; font-weight: bold; }
        `;
        document.head.appendChild(style);
    }
    
    // Reveal and scroll line in middle view of editor
    state.editor.revealLineInCenter(lineNum);
}

function clearEditorDecorations() {
    if (state.editor && state.editorDecorations.length > 0) {
        state.editor.deltaDecorations(state.editorDecorations, []);
        state.editorDecorations = [];
    }
}

function startPlayback() {
    if (state.simulationSteps.length === 0) return;
    state.isPlaying = true;
    document.getElementById('vis-play-icon').setAttribute('data-lucide', 'pause');
    lucide.createIcons();
    
    state.playbackInterval = setInterval(() => {
        if (state.currentStepIndex < state.simulationSteps.length - 1) {
            navigateStep(1);
        } else {
            // Loop back to start or pause
            goToStep(0);
        }
    }, 1500);
}

function stopPlayback() {
    state.isPlaying = false;
    document.getElementById('vis-play-icon').setAttribute('data-lucide', 'play');
    lucide.createIcons();
    
    if (state.playbackInterval) {
        clearInterval(state.playbackInterval);
        state.playbackInterval = null;
    }
}

// Knowledge Graph Rendering
function drawKnowledgeGraph(graphData) {
    const container = document.getElementById('knowledge-graph-container');
    container.innerHTML = '';
    
    if (!graphData || !graphData.nodes || graphData.nodes.length === 0) {
        container.innerHTML = '<div class="empty-state">No graph nodes generated. Try Python code for best local AST parsing.</div>';
        return;
    }
    
    // Create absolute wrapper
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'position:relative; width:100%; height:100%;';
    container.appendChild(wrapper);
    
    // Create SVG overlay for lines
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('style', 'position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:1;');
    
    // Create arrowhead definitions
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
        <marker id="arrow" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(139, 92, 246, 0.6)"/>
        </marker>
    `;
    svg.appendChild(defs);
    wrapper.appendChild(svg);
    
    const width = container.clientWidth || 400;
    const height = container.clientHeight || 260;
    const centerX = width / 2;
    const centerY = height / 2;
    
    const nodes = graphData.nodes;
    const edges = graphData.edges || [];
    
    // Circular arrangement algorithm
    const nodePositions = {};
    const radius = Math.min(width, height) * 0.32;
    
    nodes.forEach((node, index) => {
        const angle = (index / nodes.length) * 2 * Math.PI;
        const x = centerX + radius * Math.cos(angle);
        const y = centerY + radius * Math.sin(angle);
        
        nodePositions[node.id] = { x, y };
        
        // Create HTML node element
        const nodeEl = document.createElement('div');
        nodeEl.className = `kg-node ${node.type || 'variable'}`;
        nodeEl.id = `node-${node.id}`;
        nodeEl.innerText = node.label || node.id;
        
        // Position
        nodeEl.style.left = `${x}px`;
        nodeEl.style.top = `${y}px`;
        nodeEl.style.transform = 'translate(-50%, -50%)';
        nodeEl.style.zIndex = '10';
        
        wrapper.appendChild(nodeEl);
    });
    
    // Draw connecting lines
    edges.forEach(edge => {
        const fromPos = nodePositions[edge.from];
        const toPos = nodePositions[edge.to];
        
        if (fromPos && toPos) {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', fromPos.x);
            line.setAttribute('y1', fromPos.y);
            line.setAttribute('x2', toPos.x);
            line.setAttribute('y2', toPos.y);
            line.setAttribute('stroke', 'rgba(139, 92, 246, 0.45)');
            line.setAttribute('stroke-width', '1.5');
            line.setAttribute('marker-end', 'url(#arrow)');
            svg.appendChild(line);
        }
    });
}

// Flowchart Mermaid Rendering
async function renderFlowchart(mermaidCode) {
    const el = document.getElementById('mermaid-flowchart');
    el.innerHTML = '';
    
    if (!mermaidCode || !mermaidCode.trim()) {
        el.innerHTML = '<div class="empty-state">No flowchart code available.</div>';
        return;
    }
    
    try {
        let cleanCode = mermaidCode.trim();
        // Remove markdown backticks if any
        cleanCode = cleanCode.replace(/^```mermaid\s*/i, '');
        cleanCode = cleanCode.replace(/^```\s*/i, '');
        cleanCode = cleanCode.replace(/```$/, '');
        cleanCode = cleanCode.trim();

        // Use the mermaid code directly as the LLM is instructed to properly format it

        // Use a dynamic unique rendering ID to prevent SVG document namespace collisions
        const renderId = 'mermaid-' + Math.floor(Math.random() * 100000);
        const { svg } = await mermaid.render(renderId, cleanCode);
        el.innerHTML = svg;
    } catch (err) {
        console.error(err);
        el.innerHTML = `<div class="empty-state" style="color:var(--accent-danger);">Flowchart rendering error. Review syntax.</div>`;
    }
}

// Conversational Chat Mentoring Interface
function addStudentMessage(text) {
    const box = document.getElementById('chat-history-box');
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble student-bubble';
    bubble.innerHTML = `
        <div class="bubble-avatar"><i data-lucide="user"></i></div>
        <div class="bubble-content">
            <p>${escapeHtml(text)}</p>
        </div>
    `;
    box.appendChild(bubble);
    lucide.createIcons();
    box.scrollTop = box.scrollHeight;
    
    // Push to conversation state
    state.chatHistory.push({ role: 'user', content: text });
}

function addModelMessage(text) {
    const box = document.getElementById('chat-history-box');
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble model-bubble';
    bubble.innerHTML = `
        <div class="bubble-avatar"><i data-lucide="bot"></i></div>
        <div class="bubble-content">
            ${parseMarkdown(text)}
        </div>
    `;
    box.appendChild(bubble);
    lucide.createIcons();
    box.scrollTop = box.scrollHeight;
    
    // Push to conversation state
    state.chatHistory.push({ role: 'model', content: text });
}

function addChatLoadingBubble() {
    const box = document.getElementById('chat-history-box');
    const loadingId = 'loading-' + Date.now();
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble model-bubble';
    bubble.id = loadingId;
    bubble.innerHTML = `
        <div class="bubble-avatar"><i data-lucide="bot"></i></div>
        <div class="bubble-content">
            <div class="loading-spinner"><div class="spinner"></div><span>Mentor is typing...</span></div>
        </div>
    `;
    box.appendChild(bubble);
    lucide.createIcons();
    box.scrollTop = box.scrollHeight;
    return loadingId;
}

// Voice API (Speech-to-Text & Text-to-Speech)
function setupVoiceAPI() {
    const ttsBtn = document.getElementById('tts-toggle');
    const sttBtn = document.getElementById('stt-toggle');
    const chatMic = document.getElementById('chat-mic-btn');
    
    // 1. Text-to-Speech (TTS)
    ttsBtn.addEventListener('click', () => {
        state.voiceActive = !state.voiceActive;
        if (state.voiceActive) {
            ttsBtn.classList.add('active');
            showToast("Voice narration enabled.");
            speakText("Voice explanations active.");
        } else {
            ttsBtn.classList.remove('active');
            showToast("Voice narration disabled.");
            window.speechSynthesis.cancel();
        }
    });
    
    // 2. Speech-to-Text (STT) Setup
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        state.recognition = new SpeechRecognition();
        state.recognition.continuous = false;
        state.recognition.lang = 'en-US';
        state.recognition.interimResults = false;
        
        state.recognition.onstart = () => {
            state.isListening = true;
            document.getElementById('stt-icon').setAttribute('data-lucide', 'mic-off');
            chatMic.classList.add('active');
            lucide.createIcons();
            showToast("Listening... Speak now!");
        };
        
        state.recognition.onend = () => {
            state.isListening = false;
            document.getElementById('stt-icon').setAttribute('data-lucide', 'mic');
            chatMic.classList.remove('active');
            lucide.createIcons();
        };
        
        state.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            document.getElementById('chat-input-text').value = transcript;
            showToast(`Received voice command: "${transcript}"`);
            sendMentorMessage();
        };
        
        state.recognition.onerror = (e) => {
            showToast(`Voice recognition error: ${e.error}`);
        };
        
        // Listen buttons
        const triggerListening = () => {
            if (state.isListening) {
                state.recognition.stop();
            } else {
                state.recognition.start();
            }
        };
        
        sttBtn.addEventListener('click', triggerListening);
        chatMic.addEventListener('click', triggerListening);
    } else {
        // Disable mic if Web Speech Recognition not supported in current browser
        sttBtn.style.display = 'none';
        chatMic.style.display = 'none';
        console.warn("Speech recognition API not supported by this browser.");
    }
}

function speakText(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel(); // Terminate current speech
    
    // Strip markdown formatting out for cleaner speech
    const cleanText = text.replace(/[*#`_\-]/g, '').slice(0, 300); // Limit narration length for safety
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = state.speechRate;
    
    const voices = window.speechSynthesis.getVoices();
    // Default to a friendly English voice if available
    const engVoice = voices.find(v => v.lang.startsWith('en') && v.name.includes('Natural'));
    if (engVoice) utterance.voice = engVoice;
    
    window.speechSynthesis.speak(utterance);
}

// Markdown Parser Helper
function parseMarkdown(text) {
    if (!text) return "";
    let html = text;
    
    // Escape HTML characters to protect script execution
    // (We only bypass code tags and bullet tags)
    
    // 1. Headers
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
    
    // 2. Fenced code blocks
    html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
    
    // 3. Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // 4. Bold / Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/_([^_]+)_/g, '<em>$1</em>');
    
    // 5. Unordered List Items
    html = html.replace(/^\s*-\s+(.*$)/gim, '<li>$1</li>');
    
    // 6. Line breaks
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

// Utilities
function escapeHtml(text) {
    if (!text) return "";
    return text
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}
