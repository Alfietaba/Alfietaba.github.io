// ---8<--- solution
#define ROWS 5
#define COLS 6

/* BFS explores in rings of equal distance, so the first time it reaches
   the goal is the shortest path on an unweighted grid. 1 = wall. */
int shortest_path(const int grid[ROWS][COLS], int sr, int sc, int gr, int gc) {
    if (grid[sr][sc] || grid[gr][gc]) return -1;
    int dist[ROWS][COLS];
    for (int r = 0; r < ROWS; r++)
        for (int c = 0; c < COLS; c++) dist[r][c] = -1;

    int qr[ROWS * COLS], qc[ROWS * COLS], head = 0, tail = 0;
    qr[tail] = sr; qc[tail++] = sc;
    dist[sr][sc] = 0;

    const int dr[4] = {1, -1, 0, 0}, dc[4] = {0, 0, 1, -1};
    while (head < tail) {
        int r = qr[head], c = qc[head++];
        if (r == gr && c == gc) return dist[r][c];
        for (int k = 0; k < 4; k++) {
            int nr = r + dr[k], nc = c + dc[k];
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
            if (grid[nr][nc] || dist[nr][nc] != -1) continue;
            dist[nr][nc] = dist[r][c] + 1;
            qr[tail] = nr; qc[tail++] = nc;
        }
    }
    return -1;   /* goal not reachable */
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    const int g[ROWS][COLS] = {
        {0, 0, 0, 0, 1, 0},
        {1, 1, 0, 1, 1, 0},
        {0, 0, 0, 0, 0, 0},
        {0, 1, 1, 1, 1, 0},
        {0, 0, 0, 0, 1, 0},
    };
    assert(shortest_path(g, 0, 0, 0, 0) == 0);
    assert(shortest_path(g, 0, 0, 2, 0) == 6);
    assert(shortest_path(g, 0, 0, 0, 5) == 9);
    assert(shortest_path(g, 0, 0, 4, 3) == 11);
    assert(shortest_path(g, 0, 0, 0, 4) == -1);
    const int boxed[ROWS][COLS] = {
        {0, 1, 0, 0, 0, 0},
        {1, 1, 0, 0, 0, 0},
        {0, 0, 0, 0, 0, 0},
        {0, 0, 0, 0, 0, 0},
        {0, 0, 0, 0, 0, 0},
    };
    assert(shortest_path(boxed, 0, 0, 4, 5) == -1);
    puts("gridbfs ok");
    return 0;
}
