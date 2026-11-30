// ---8<--- solution
#include <stdint.h>
#include <stdbool.h>

/* Store a known multi-byte value and look at its lowest-addressed byte.
   Little-endian puts the least significant byte (0x01) first. */
bool is_little_endian(void) {
    uint32_t x = 1;
    return *(uint8_t *)&x == 1;
}

/* Byte swap a 32-bit value, for when you receive big-endian data. */
uint32_t swap32(uint32_t x) {
    return  (x >> 24)
         | ((x >>  8) & 0x0000FF00u)
         | ((x <<  8) & 0x00FF0000u)
         |  (x << 24);
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    assert(is_little_endian());          /* x86 and ARM in little-endian mode */
    assert(swap32(0x12345678u) == 0x78563412u);
    assert(swap32(swap32(0xDEADBEEFu)) == 0xDEADBEEFu);
    puts("endian ok");
    return 0;
}
