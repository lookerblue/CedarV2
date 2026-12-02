namespace CedarLayout.Components.Layout;

/// <summary>
/// 主菜单数据源。集中一处维护菜单结构，便于后续接入权限过滤或后端配置下发，
/// 避免菜单项散落在 Razor 标记中难以维护。
/// </summary>
public static class CdMenuProvider
{
    /// <summary>
    /// 主菜单结构定义。示例数据指向框架自带的演示页面；
    /// 其中带查询字符串的地址语义上表示同一页面的不同视图，用于演示二级菜单导航，
    /// 后续接入真实业务页面时替换 <c>Href</c> 即可。
    /// </summary>
    private static readonly CdMenuItem[] MainMenuItems =
    [
        CdMenuItem.Leaf("首页", "", "bi bi-house-door", exactMatch: true),

        CdMenuItem.Leaf("计数器", "counter", "bi bi-plus-square"),

        CdMenuItem.Leaf("天气", "weather", "bi bi-cloud-sun"),

        CdMenuItem.Leaf("双表格测试", "weather2", "bi bi-table"),

        CdMenuItem.Group(
            "示例数据",
            "bi bi-collection",
            CdMenuItem.Leaf("计数器演示", "counter?view=demo"),
            CdMenuItem.Leaf("天气演示", "weather?view=demo")),

        CdMenuItem.Group(
            "系统工具",
            "bi bi-gear",
            CdMenuItem.Leaf("交互能力", "counter?tool=interactive"),
            CdMenuItem.Leaf("数据展示", "weather?tool=display")),
    ];

    /// <summary>
    /// 获取主菜单结构。
    /// </summary>
    /// <returns>只读的主菜单节点集合，按侧栏中的显示顺序排列。</returns>
    public static IReadOnlyList<CdMenuItem> GetMainMenu() => MainMenuItems;
}
