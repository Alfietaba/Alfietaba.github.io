// ---8<--- solution
/* XOR cancels pairs: x ^ x == 0 and x ^ 0 == x, and order doesn't matter. */
int single_number(const int *a, int n) {
    int x = 0;
    for (int i = 0; i < n; i++) x ^= a[i];
    return x;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    int a[] = {4, 1, 2, 1, 2};       assert(single_number(a, 5) == 4);
    int b[] = {7};                   assert(single_number(b, 1) == 7);
    int c[] = {-3, 9, 9, -3, 0};     assert(single_number(c, 5) == 0);
    int d[] = {-5, 2, 2};            assert(single_number(d, 3) == -5);
    puts("single ok");
    return 0;
}
