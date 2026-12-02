/**
 * CdDataGrid —— 冻结列自适应偏移测量模块。
 *
 * 为什么需要 JS：冻结列使用 CSS position: sticky，其 left 偏移必须是绝对像素值，
 * 而 QuickGrid 的列宽默认随内容自适应。JS 在渲染后测量各冻结列（含选择列）的
 * 实际宽度并累加，把结果写入对应单元格的 CSS 变量 --cd-freeze-left-N，
 * 样式表据此设置 sticky left，从而实现「冻结列随内容自适应宽度」。
 *
 * 该文件为 ES 模块，由组件通过 IJSRuntime 动态 import 后调用，不挂载 window。
 */

/**
 * 冻结偏移测量逻辑，封装在一个可释放对象中，
 * 组件销毁时调用 dispose() 注销 ResizeObserver 与事件监听。
 *
 * @param {HTMLElement} bodyElement 滚动容器（.cd-grid__body）。
 * @param {number} frozenColumns 需要冻结的数据列数（不含选择列）。
 * @param {object} [dotNetRef] 可选：DotNetObjectReference，当检测到数据视图
 *   变更（翻页 / 排序 / 数据源刷新）时调用其 OnDataViewChangedAsync 方法，
 *   用于让组件清除选择状态。
 * @returns {{ dispose: () => void }}
 */
export function attachFreeze(bodyElement, frozenColumns, dotNetRef) {
    const table = bodyElement?.querySelector('table.quickgrid, table');

    if (!table) {
        return { dispose() { } };
    }

    /** 是否启用了选择列（选择列恒为第 0 列，需计入偏移） */
    const hasSelectCol = bodyElement.dataset.selectable === 'true';

    /** 实际需要冻结的总列数 = 选择列(0/1) + 数据冻结列数 */
    const totalFreezeCols = (hasSelectCol ? 1 : 0) + Number(frozenColumns || 0);

    /**
     * 隐藏占位空行。QuickGrid 分页模式下，最后一页数据不足 ItemsPerPage 时，
     * 会用「所有单元格均为空」的 <tr> 填充剩余行。这里识别这类行并添加
     * .cd-grid__row--placeholder 类（样式表据此 display:none）。
     * 必须精确判断「整行所有 td 都为空」，避免误伤含空单元格的真实数据行。
     */
    const hidePlaceholderRows = () => {
        const tbody = table.tBodies?.[0];
        if (!tbody) {
            return;
        }
        for (const row of Array.from(tbody.rows)) {
            const cells = Array.from(row.cells);
            // 占位行：无任何单元格，或所有单元格都无子节点（无文本/无元素）
            const isEmptyRow = cells.length === 0 ||
                cells.every(cell => cell.childNodes.length === 0);
            if (isEmptyRow) {
                row.classList.add('cd-grid__row--placeholder');
            } else {
                row.classList.remove('cd-grid__row--placeholder');
            }
        }
    };

    /**
     * 读取 thead 与 tbody 第一行的所有 th/td，确定每列的冻结标记与宽度。
     * 为避免频繁查询，用 data 属性标记列索引，测量时按索引对齐 thead 与 tbody。
     */
    const measure = () => {
        // 占位行隐藏：与冻结列无关，任何分页场景都需执行
        hidePlaceholderRows();

        if (totalFreezeCols <= 0) {
            return;
        }

        const headerCells = Array.from(table.tHead?.rows[0]?.cells ?? []);
        const bodyRows = Array.from(table.tBodies ?? []).flatMap(b => Array.from(b.rows));

        if (headerCells.length === 0) {
            return;
        }

        // 逐列累加偏移
        let accumulated = 0;

        for (let i = 0; i < headerCells.length && i < totalFreezeCols; i++) {
            const th = headerCells[i];

            // 当前列的 sticky left = 前面所有列宽度之和
            const leftOffset = accumulated;
            applySticky(th, leftOffset, i === totalFreezeCols - 1);

            // 表体对应列（所有数据行的第 i 列）
            for (const row of bodyRows) {
                const td = row.cells[i];
                if (td) {
                    applySticky(td, leftOffset, i === totalFreezeCols - 1);
                }
            }

            // 累加当前列宽度（用 th 的实际渲染宽度，含 padding/border）
            accumulated += th.offsetWidth;
        }
    };

    /**
     * 给单个单元格写入 sticky 左偏移与「是否为最右冻结列」标记。
     * @param {HTMLElement} cell th 或 td
     * @param {number} leftOffset 左偏移（px）
     * @param {boolean} isLast 是否为最后一个冻结列（用于描边阴影）
     */
    const applySticky = (cell, leftOffset, isLast) => {
        cell.classList.add('cd-grid__col-freeze');
        cell.style.left = `${leftOffset}px`;
        if (isLast) {
            cell.classList.add('cd-grid__col-freeze--last');
        } else {
            cell.classList.remove('cd-grid__col-freeze--last');
        }
    };

    // 初次测量（微任务延迟，确保 Blazor 已完成 DOM 渲染）
    let measureScheduled = false;
    const scheduleMeasure = () => {
        if (measureScheduled) {
            return;
        }
        measureScheduled = true;
        requestAnimationFrame(() => {
            measureScheduled = false;
            measure();
        });
    };

    scheduleMeasure();

    // 监听容器尺寸变化：列宽随内容/容器变化时重新测量
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => scheduleMeasure());
        resizeObserver.observe(bodyElement);
        if (table.tHead) {
            resizeObserver.observe(table.tHead);
        }
    }

    // 监听表体结构变化：翻页/筛选/排序时 QuickGrid 会重建 tbody 内的行，
    // 新渲染的 td 元素没有冻结类与 left 偏移，必须重新执行 measure 给它们补上。
    // ResizeObserver 无法捕获这类「行替换」——表头与容器尺寸都不变，因此必须
    // 用 MutationObserver 监听表结构变化。直接观察 table 本身（含子树），
    // 无论 QuickGrid 是替换整个 tbody 还是仅更新内部 tr，都能被捕获。
    //
    // 同时监听 characterData：当翻页前后每页行数相同（都是满页）时，Blazor 的
    // diff 可能复用 tr 元素、仅更新 td 内文本节点而不增删节点，此时 childList
    // 不会触发。characterData 能捕获这种「单元格文本替换」。
    let mutationObserver = null;
    if (typeof MutationObserver !== 'undefined') {
        mutationObserver = new MutationObserver((mutations) => {
            scheduleMeasure();

            // 通知数据视图变更：仅在确实发生了「行增删」或「单元格文本变化」时触发。
            // 勾选 checkbox 只改 input.checked 属性（attribute mutation），不会产生
            // childList / characterData 记录，因此不会误触发清除选择。
            if (dotNetRef) {
                const dataViewChanged = mutations.some(m =>
                    m.type === 'characterData' ||
                    (m.type === 'childList' &&
                        (m.addedNodes.length > 0 || m.removedNodes.length > 0)));
                if (dataViewChanged) {
                    notifyDataViewChanged();
                }
            }
        });
        mutationObserver.observe(table, { childList: true, subtree: true, characterData: true });
    }

    /**
     * 通知 .NET 侧数据视图已变更（翻页/排序），触发组件清除选择状态。
     * 用 requestAnimationFrame 去抖：一次翻页/排序可能产生多条 mutation 记录，
     * 合并为一次回调，避免重复通知。
     */
    let notifyScheduled = false;
    const notifyDataViewChanged = () => {
        if (notifyScheduled) {
            return;
        }
        notifyScheduled = true;
        requestAnimationFrame(() => {
            notifyScheduled = false;
            if (dotNetRef && typeof dotNetRef.invokeMethodAsync === 'function') {
                dotNetRef.invokeMethodAsync('OnDataViewChangedAsync').catch(() => { });
            }
        });
    };

    // 兜底：窗口尺寸变化时重新测量
    const onWindowResize = () => scheduleMeasure();
    window.addEventListener('resize', onWindowResize);

    return {
        dispose() {
            if (resizeObserver) {
                resizeObserver.disconnect();
                resizeObserver = null;
            }
            if (mutationObserver) {
                mutationObserver.disconnect();
                mutationObserver = null;
            }
            window.removeEventListener('resize', onWindowResize);
        }
    };
}

/**
 * 设置全选 checkbox 的 checked（勾选）与 indeterminate（半选）状态。
 *
 * 为什么需要 JS：indeterminate 是 DOM 属性而非 HTML attribute，
 * Blazor 的 AddAttribute 只能写 HTML attribute，无法设置它；
 * checked 也需要在「渲染完成后」基于当前页实际数据项重新计算（排序/分页
 * 由 QuickGrid 内部处理、不回写数据源），故统一经 JS 写入 DOM 属性。
 *
 * @param {HTMLInputElement} element 全选 checkbox 元素。
 * @param {boolean} checked 是否勾选。
 * @param {boolean} indeterminate 是否处于半选态。
 */
export function setSelectAllState(element, checked, indeterminate) {
    if (element) {
        element.checked = !!checked;
        element.indeterminate = !!indeterminate;
    }
}

