// ---8<--- solution
#include <stdint.h>

/* In real firmware this would be the datasheet address, for example:
   #define LED_PORT (*(volatile uint32_t *)0x40020014u)
   Here it points at a variable so the code can be tested on a PC. */
static volatile uint32_t fake_port;
#define LED_PORT (*(volatile uint32_t *)&fake_port)

#define NUM_LEDS 8

/* volatile stops the compiler caching or removing register accesses.
   Each function does read-modify-write so the other pins are untouched. */
void led_on(unsigned n)     { if (n < NUM_LEDS) LED_PORT |=  (1u << n); }
void led_off(unsigned n)    { if (n < NUM_LEDS) LED_PORT &= ~(1u << n); }
void led_toggle(unsigned n) { if (n < NUM_LEDS) LED_PORT ^=  (1u << n); }
int  led_is_on(unsigned n)  { return n < NUM_LEDS && ((LED_PORT >> n) & 1u); }
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    fake_port = 0xF00u;                 /* pretend other pins are in use */
    led_on(0); led_on(3);
    assert(fake_port == 0xF09u);
    led_toggle(3); led_toggle(1);
    assert(fake_port == 0xF03u);
    led_off(0);
    assert(fake_port == 0xF02u);
    led_on(9);                          /* out of range: ignored */
    assert(fake_port == 0xF02u);
    assert(led_is_on(1) && !led_is_on(0) && !led_is_on(12));
    puts("leds ok");
    return 0;
}
