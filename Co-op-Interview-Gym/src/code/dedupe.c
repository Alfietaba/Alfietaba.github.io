// ---8<--- solution
/* Two indices: w is where the next unique value goes, r scans ahead. */
int remove_duplicates(int *a, int n) {
    if (n == 0) return 0;
    int w = 1;
    for (int r = 1; r < n; r++) {
        if (a[r] != a[w - 1]) a[w++] = a[r];
    }
    return w;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    int a[] = {1, 1, 2, 3, 3, 3, 7};
    int n = remove_duplicates(a, 7);
    assert(n == 4 && a[0] == 1 && a[1] == 2 && a[2] == 3 && a[3] == 7);
    int b[] = {5};  assert(remove_duplicates(b, 1) == 1 && b[0] == 5);
    assert(remove_duplicates(b, 0) == 0);
    int c[] = {2, 2, 2}; assert(remove_duplicates(c, 3) == 1 && c[0] == 2);
    int d[] = {-4, -1, 0, 6}; assert(remove_duplicates(d, 4) == 4);
    puts("dedupe ok");
    return 0;
}
