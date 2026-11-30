// ---8<--- solution
#include <stdint.h>
#include <stdbool.h>

/* 1u << n builds a mask with only bit n set. Use 1u, not 1: shifting a
   signed 1 into bit 31 is undefined behaviour. */
uint32_t set_bit(uint32_t x, unsigned n)    { return x |  (1u << n); }
uint32_t clear_bit(uint32_t x, unsigned n)  { return x & ~(1u << n); }
uint32_t toggle_bit(uint32_t x, unsigned n) { return x ^  (1u << n); }
bool     check_bit(uint32_t x, unsigned n)  { return (x >> n) & 1u; }
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    assert(set_bit(0x00, 3) == 0x08);
    assert(set_bit(0x08, 3) == 0x08);
    assert(clear_bit(0xFF, 0) == 0xFE);
    assert(toggle_bit(0xA5, 7) == 0x25);
    assert(check_bit(0x80000000u, 31) == true);
    assert(check_bit(0x10, 3) == false);
    assert(set_bit(0, 31) == 0x80000000u);
    puts("bits ok");
    return 0;
}
