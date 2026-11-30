// ---8<--- solution
/* XOR swap works because (a^b)^b == a. It breaks if both pointers are the
   same address: the first line zeroes the value. A temp variable is
   clearer, and compilers turn it into register moves anyway. */
void xor_swap(int *a, int *b) {
    if (a == b) return;
    *a ^= *b;
    *b ^= *a;
    *a ^= *b;
}

void temp_swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    int x = 3, y = -9;
    xor_swap(&x, &y); assert(x == -9 && y == 3);
    xor_swap(&x, &x); assert(x == -9);
    temp_swap(&x, &y); assert(x == 3 && y == -9);
    puts("swap ok");
    return 0;
}
