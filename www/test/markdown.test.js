"use strict";

const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

const {
    renderMarkdown,
    renderMarkdownDocument
} = require("../src/markdown");

test("renders stable unique heading anchors and metadata on request", function() {
    const document = renderMarkdownDocument(
        "## Quick Start\n\n" +
        "### Search & Filters\n\n" +
        "## Quick Start\n\n" +
        "### Café gear\n\n" +
        "### Ready :smile:\n",
        {headingLevels: [2, 3]}
    );

    assert.deepEqual(document.headings, [
        {level: 2, id: "quick-start", title: "Quick Start"},
        {level: 3, id: "search-filters", title: "Search & Filters"},
        {level: 2, id: "quick-start-2", title: "Quick Start"},
        {level: 3, id: "cafe-gear", title: "Café gear"},
        {level: 3, id: "ready", title: "Ready 😄"}
    ]);
    assert.match(document.html, /<h2 id="quick-start">Quick Start<\/h2>/);
    assert.match(document.html, /<h3 id="search-filters">Search &amp; Filters<\/h3>/);
    assert.match(document.html, /<h2 id="quick-start-2">Quick Start<\/h2>/);
    assert.match(document.html, /<h3 id="cafe-gear">Café gear<\/h3>/);
    assert.match(document.html, /<h3 id="ready">Ready 😄<\/h3>/);
});

test("keeps generated heading IDs unique when text resembles a suffix", function() {
    const document = renderMarkdownDocument(
        "## Foo\n\n## Foo 2\n\n## Foo\n"
    );

    assert.deepEqual(document.headings.map(heading => heading.id), [
        "foo", "foo-2", "foo-3"
    ]);
});

test("makes document tables responsive without changing standard rendering", function() {
    const source = "| Ability | Effect |\n| --- | --- |\n| Focus | +1 |\n";
    const document = renderMarkdownDocument(source);

    assert.match(document.html,
        /<div class="table-responsive"><table class="table table-sm table-bordered">/);
    assert.doesNotMatch(renderMarkdown(source), /table-responsive|class="table/);
});

// Catches a renderer mutation that drops standard Markdown formatting or links.
test("renders expected Markdown formatting", function() {
    const html = renderMarkdown(
        "# Field Notes\n\nThe **amber ward** restores [focus](https://example.test/guide)."
    );

    assert.equal(html,
        "<h1>Field Notes</h1>\n" +
        "<p>The <strong>amber ward</strong> restores " +
        "<a href=\"https://example.test/guide\">focus</a>.</p>\n");
});

// Catches the server renderer collapsing legacy soft line breaks and making
// command sequences read as one continuous paragraph.
test("preserves soft line breaks in Smithing-style instructions", function() {
    const html = renderMarkdown(
        "You will use the following commands:\n" +
        "recipe smithing\n" +
        "recipe smithing [name]\n" +
        "smith [tool/component] [tool/component] [component] [component] etc\n" +
        "other items in the room can impact your ability to execute a smithing iteration."
    );

    assert.equal(html,
        "<p>You will use the following commands:<br>\n" +
        "recipe smithing<br>\n" +
        "recipe smithing [name]<br>\n" +
        "smith [tool/component] [tool/component] [component] [component] etc<br>\n" +
        "other items in the room can impact your ability to execute a smithing iteration.</p>\n");
});

// Catches the Markdown renderer dropping the legacy emoji shortcode support
// while preserving literal shortcode-like text in code and unknown names.
test("renders legacy emoji shortcodes without changing code or unknown names", function() {
    const html = renderMarkdown(
        "Ready :smile: :+1: unknown :not_a_legendhub_emoji: " +
        "code `:smile:` emoticon :)"
    );

    assert.equal(html,
        "<p>Ready 😄 👍 unknown :not_a_legendhub_emoji: " +
        "code <code>:smile:</code> emoticon :)</p>\n");
});

// Catches legacy wiki emphasis being shown as literal markup or approved tags
// retaining attributes that could become executable browser behavior.
test("renders approved legacy inline HTML without attributes", function() {
    const html = renderMarkdown(
        "A species of <i>white sage</i>.\n\n" +
        "<b><u>Seeds</b></u>\n\n" +
        "<strong class=\"loud\" onclick=\"alert(1)\">Location:</strong>" +
        "<br data-gap=\"1\">Here"
    );

    assert.equal(html,
        "<p>A species of <i>white sage</i>.</p>\n" +
        "<p><b><u>Seeds</b></u></p>\n" +
        "<p><strong>Location:</strong><br>Here</p>\n");
    assert.doesNotMatch(html, /class=|onclick=|data-gap=/i);
});

// Catches legacy quest, mob, and item text showing its hand-written links as literal
// "<a href=...>" markup instead of working links.
test("renders legacy anchors that carry only a safe href", function() {
    assert.equal(
        renderMarkdown("kill it (<a href=\"/quests/details.html?id=41\">Sidhe friendship</a> needed)"),
        "<p>kill it (<a href=\"/quests/details.html?id=41\">Sidhe friendship</a> needed)</p>\n");
    assert.equal(
        renderMarkdown("See <a href='../mobs/details.html?id=240'>the mob</a>, " +
            "<A HREF=http://www.legenddb.com>LegendDB</A>, and " +
            "<a href=\"https://www.legendhub.org/items/details.html?id=7&amp;x=1\"><b>this</b></a>."),
        "<p>See <a href=\"../mobs/details.html?id=240\">the mob</a>, " +
        "<a href=\"http://www.legenddb.com\">LegendDB</a>, and " +
        "<a href=\"https://www.legendhub.org/items/details.html?id=7&amp;x=1\"><b>this</b></a>.</p>\n");
});

// Catches the legacy anchor allowance admitting executable URLs, extra attributes,
// or unbalanced tags that would turn the rest of a page into a link.
test("keeps unsafe, decorated, and unbalanced legacy anchors as literal text", function() {
    for (const source of [
        "<a href=\"javascript:alert(1)\">x</a>",
        "<a href=\"JaVaScRiPt:alert(1)\">x</a>",
        "<a href=\"data:text/html,x\">x</a>",
        "<a href=\"//evil.example/x\">x</a>",
        "<a href=\"vbscript:x\">x</a>",
        "<a href=\"/ok\" onclick=\"alert(1)\">x</a>",
        "<a href=\"/ok\" target=\"_blank\">x</a>",
        "<a name=\"top\">x</a>",
        "<a>x</a>",
        "<a href=\"/never-closed\">x",
        "stray</a> close",
        "<a href=\"/outer\">a <a href=\"/inner\">b</a>"
    ]) {
        const html = renderMarkdown(source);
        assert.doesNotMatch(html, /<a\b[^>]*(javascript|data:|vbscript|\/\/evil|onclick|target|name=)/i, source);
        const opens = (html.match(/<a\b/gi) || []).length;
        const closes = (html.match(/<\/a>/gi) || []).length;
        assert.equal(opens, closes, `balanced anchors for ${source}: ${html}`);
    }
    assert.equal(renderMarkdown("<a href=\"/never-closed\">x"),
        "<p>&lt;a href=&quot;/never-closed&quot;&gt;x</p>\n");
    assert.equal(renderMarkdown("<a href=\"/outer\">a <a href=\"/inner\">b</a>"),
        "<p>&lt;a href=&quot;/outer&quot;&gt;a <a href=\"/inner\">b</a></p>\n");
});

// Catches a renderer mutation that permits unsafe Markdown link protocols.
test("does not render unsafe Markdown links", function() {
    const html = renderMarkdown("[dangerous link](javascript:alert(1))");

    assert.equal(html, "<p>[dangerous link](javascript:alert(1))</p>\n");
    assert.doesNotMatch(html, /href=/i);
});

// Catches a renderer mutation that permits raw script elements into page output.
test("escapes raw script tags", function() {
    const html = renderMarkdown("<script>alert(1)</script>");

    assert.equal(html, "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n");
    assert.doesNotMatch(html, /<script\b/i);
});

// Catches a renderer mutation that treats event-handler attributes as executable HTML.
test("does not create elements with inline event handlers", function() {
    const html = renderMarkdown(
        "<a href=\"https://example.test\" onclick=\"alert(1)\">click</a>"
    );

    assert.doesNotMatch(html, /<a\b[^>]*\sonclick=/i);
    assert.match(html, /&lt;a href=&quot;/);
});

// Catches a renderer mutation that allows dangerous raw HTML elements through unchanged.
test("escapes dangerous raw HTML", function() {
    const html = renderMarkdown("<img src=x onerror=alert(1)>");
    const structuralHtml = renderMarkdown("<div>structural content</div>");

    assert.equal(html, "<p>&lt;img src=x onerror=alert(1)&gt;</p>\n");
    assert.doesNotMatch(html, /<img\b/i);
    assert.equal(structuralHtml,
        "<p>&lt;div&gt;structural content&lt;/div&gt;</p>\n");
});

function loadAppWithoutDatabaseMetadataQuery() {
    const originalLoad = Module._load;
    Module._load = function(request, parent, isMain) {
        if (request === "sync-rpc")
            return () => () => [];
        return originalLoad.call(this, request, parent, isMain);
    };

    try {
        return require("../src/create-app")({logging: false});
    }
    finally {
        Module._load = originalLoad;
    }
}

function detailFixture(query) {
    const timestamp = "2026-08-22T12:00:00.000Z";
    if (query.includes("getItemHistoryById")) {
        return {
            getItemHistoryById: {
                item: {
                    ac: 0,
                    alignRestriction: 0,
                    constitution: 0,
                    dexterity: 0,
                    getHistories: [{
                        id: 2101,
                        item: {modifiedBy: "Archivist", modifiedOn: timestamp}
                    }],
                    getMob: null,
                    getQuest: null,
                    id: 101,
                    mind: 0,
                    modifiedBy: "Archivist",
                    modifiedOn: timestamp,
                    name: "Ember lantern",
                    netStat: 0,
                    notes: "# Historic ember notes\n\n<script>history-unsafe</script>",
                    perception: 0,
                    rent: 5,
                    slot: 0,
                    slots: [0],
                    spirit: 0,
                    strength: 0,
                    uniqueWear: false,
                    value: 0,
                    weight: 1
                }
            },
            getItemStatCategories: []
        };
    }
    if (query.includes("getMobHistoryById")) {
        return {
            getMobHistoryById: {
                mob: {
                    aggro: false,
                    areaId: 11,
                    areaName: "Thebes",
                    eraId: 1,
                    eraName: "Ancient",
                    getHistories: [{
                        id: 2201,
                        mob: {modifiedBy: "Archivist", modifiedOn: timestamp}
                    }],
                    getItems: [],
                    gold: 12,
                    id: 201,
                    modifiedBy: "Archivist",
                    modifiedOn: timestamp,
                    name: "Test sentry",
                    notes: "# Historic sentry notes\n\n<script>history-unsafe</script>",
                    xp: 450
                }
            }
        };
    }
    if (query.includes("getQuestHistoryById")) {
        return {
            getQuestHistoryById: {
                quest: {
                    areaId: 11,
                    areaName: "Thebes",
                    eraId: 1,
                    eraName: "Ancient",
                    getHistories: [{
                        id: 2301,
                        quest: {modifiedBy: "Archivist", modifiedOn: timestamp}
                    }],
                    getItems: [],
                    id: 301,
                    modifiedBy: "Archivist",
                    modifiedOn: timestamp,
                    stat: false,
                    title: "A representative quest",
                    whoises: "Sentry",
                    content: "# Historic quest briefing\n\n<script>history-unsafe</script>"
                }
            }
        };
    }
    if (query.includes("getWikiPageHistoryById")) {
        return {
            getWikiPageHistoryById: {
                wikiPage: {
                    categoryId: 4,
                    categoryName: "Guides",
                    content: "# Historic guide text\n\n<script>history-unsafe</script>",
                    getHistories: [{
                        id: 2401,
                        wikiPage: {modifiedBy: "Archivist", modifiedOn: timestamp}
                    }],
                    id: 401,
                    modifiedBy: "Archivist",
                    modifiedOn: timestamp,
                    subcategoryId: 41,
                    subcategoryName: "Getting Started",
                    title: "A representative wiki page"
                }
            }
        };
    }
    if (query.includes("getItemById")) {
        return {
            getItemById: {
                ac: 0,
                alignRestriction: 0,
                constitution: 0,
                dexterity: 0,
                getHistories: [{
                    id: 1101,
                    item: {modifiedBy: "Archivist", modifiedOn: timestamp}
                }],
                getMob: null,
                getQuest: null,
                id: 101,
                mind: 0,
                modifiedBy: "Archivist",
                modifiedOn: timestamp,
                name: "Ember lantern",
                netStat: 0,
                notes: "# Ember notes\n\n**Server-rendered item text**",
                perception: 0,
                rent: 5,
                slot: 0,
                slots: [0],
                spirit: 0,
                strength: 0,
                uniqueWear: false,
                value: 0,
                weight: 1
            },
            getItemStatCategories: []
        };
    }
    if (query.includes("getMobById")) {
        return {
            getMobById: {
                aggro: false,
                areaId: 11,
                areaName: "Thebes",
                eraId: 1,
                eraName: "Ancient",
                getHistories: [{
                    id: 1201,
                    mob: {modifiedBy: "Archivist", modifiedOn: timestamp}
                }],
                getItems: [],
                gold: 12,
                id: 201,
                modifiedBy: "Archivist",
                modifiedOn: timestamp,
                name: "Test sentry",
                notes: "# Sentry notes\n\n**Server-rendered mob text**",
                xp: 450
            }
        };
    }
    if (query.includes("getQuestById")) {
        return {
            getQuestById: {
                areaId: 11,
                areaName: "Thebes",
                eraId: 1,
                eraName: "Ancient",
                getHistories: [{
                    id: 1301,
                    quest: {modifiedBy: "Archivist", modifiedOn: timestamp}
                }],
                getItems: [],
                id: 301,
                modifiedBy: "Archivist",
                modifiedOn: timestamp,
                stat: false,
                title: "A representative quest",
                whoises: "Sentry",
                content: "# Quest briefing\n\n**Server-rendered quest text**"
            }
        };
    }
    if (query.includes("getWikiPageById")) {
        return {
            getWikiPageById: {
                categoryId: 4,
                categoryName: "Guides",
                content: "# Guide text\n\n**Server-rendered wiki text**",
                getHistories: [{
                    id: 1401,
                    wikiPage: {modifiedBy: "Archivist", modifiedOn: timestamp}
                }],
                id: 401,
                modifiedBy: "Archivist",
                modifiedOn: timestamp,
                subcategoryId: 41,
                subcategoryName: "Getting Started",
                title: "A representative wiki page"
            }
        };
    }
    throw new Error("No detail fixture matches the GraphQL query.");
}

// Catches routes that pass raw Markdown to display templates, restore AngularJS display roots,
// or drop the native history disclosure's accessible name.
test("detail pages contain rendered Markdown and history links without JavaScript", async function(t) {
    const app = loadAppWithoutDatabaseMetadataQuery();
    const apiUtils = require("../src/routes/api/utils");
    const originalPostAsync = apiUtils.postAsync;
    apiUtils.postAsync = async function(query) {
        return detailFixture(query);
    };
    t.after(function() {
        apiUtils.postAsync = originalPostAsync;
    });

    const server = await new Promise(function(resolve) {
        const listeningServer = app.listen(0, "127.0.0.1", function() {
            resolve(listeningServer);
        });
    });
    t.after(function() {
        return new Promise(function(resolve, reject) {
            server.close(function(error) {
                if (error)
                    reject(error);
                else
                    resolve();
            });
        });
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const pages = [
        {path: "/items/details.html?id=101", heading: "Ember notes", historyId: 1101, historyLabel: "Show 1 item revisions"},
        {path: "/mobs/details.html?id=201", heading: "Sentry notes", historyId: 1201, historyLabel: "Show 1 mob revisions"},
        {path: "/quests/details.html?id=301", heading: "Quest briefing", historyId: 1301, historyLabel: "Show 1 quest revisions"},
        {path: "/wiki/details.html?id=401", heading: "Guide text", historyId: 1401, historyLabel: "Show 1 wiki revisions"}
    ];

    for (const page of pages) {
        const response = await fetch(`${baseUrl}${page.path}`);
        const html = await response.text();

        assert.equal(response.status, 200, page.path);
        assert.match(html, new RegExp(`<h1>${page.heading}</h1>`), page.path);
        assert.match(html, new RegExp(`/history\\.html\\?id=${page.historyId}`), page.path);
        assert.match(html, new RegExp(`aria-label="${page.historyLabel}"`), page.path);
        assert.doesNotMatch(html, /<body\b[^>]*\bng-app=/i, page.path);
    }
});

// Catches history routes that skip safe Markdown rendering or lose their active revision/latest-version output.
test("history pages render sanitized revision Markdown and active revision navigation", async function(t) {
    const app = loadAppWithoutDatabaseMetadataQuery();
    const apiUtils = require("../src/routes/api/utils");
    const originalPostAsync = apiUtils.postAsync;
    apiUtils.postAsync = async function(query) {
        return detailFixture(query);
    };
    t.after(function() {
        apiUtils.postAsync = originalPostAsync;
    });

    const server = await new Promise(function(resolve) {
        const listeningServer = app.listen(0, "127.0.0.1", function() {
            resolve(listeningServer);
        });
    });
    t.after(function() {
        return new Promise(function(resolve, reject) {
            server.close(function(error) {
                if (error)
                    reject(error);
                else
                    resolve();
            });
        });
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const pages = [
        {activeId: 2101, entityId: 101, heading: "Historic ember notes", path: "/items/history.html?id=2101", route: "items"},
        {activeId: 2201, entityId: 201, heading: "Historic sentry notes", path: "/mobs/history.html?id=2201", route: "mobs"},
        {activeId: 2301, entityId: 301, heading: "Historic quest briefing", path: "/quests/history.html?id=2301", route: "quests"},
        {activeId: 2401, entityId: 401, heading: "Historic guide text", path: "/wiki/history.html?id=2401", route: "wiki"}
    ];

    for (const page of pages) {
        const response = await fetch(`${baseUrl}${page.path}`);
        const html = await response.text();

        assert.equal(response.status, 200, page.path);
        assert.match(html, new RegExp(`<h1>${page.heading}</h1>`), page.path);
        assert.match(html, new RegExp(`href="/${page.route}/details\\.html\\?id=${page.entityId}"[^>]*>view latest version`), page.path);
        assert.match(html, new RegExp(`href="/${page.route}/history\\.html\\?id=${page.activeId}" class="[^"]*list-group-item-action active"`), page.path);
        assert.match(html, /&lt;script&gt;history-unsafe&lt;\/script&gt;/, page.path);
        assert.doesNotMatch(html, /<script>history-unsafe<\/script>/, page.path);
    }
});
