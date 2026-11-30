// ---8<--- solution
#include <stdint.h>

/* x & (x - 1) clears the lowest set bit, so the loop runs once per 1-bit. */
int count_set_bits(uint32_t x) {
    int count = 0;
    while (x) {
        x &= x - 1;
        count++;
    }
    return count;
}

/* Trailing zeros: shift right until the lowest bit is 1. Define 0 -> 32. */
int count_trailing_zeros(uint32_t x) {
    if (x == 0) return 32;
    int n = 0;
    while ((x & 1u) == 0) {
        x >>= 1;
        n++;
    }
    return n;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    assert(count_set_bits(0) == 0);
    assert(count_set_bits(0xFF) == 8);
    assert(count_set_bits(0xFFFFFFFFu) == 32);
    assert(count_set_bits(0x80000001u) == 2);
    assert(count_trailing_zeros(8) == 3);
    assert(count_trailing_zeros(1) == 0);
    assert(count_trailing_zeros(0x80000000u) == 31);
    assert(count_trailing_zeros(0) == 32);
    assert(count_trailing_zeros(12) == 2);
    puts("popcount ok");
    return 0;
}
