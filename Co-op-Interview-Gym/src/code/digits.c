// ---8<--- solution
/* % 10 peels off the last digit, / 10 drops it. */
unsigned sum_digits(unsigned x) {
    unsigned sum = 0;
    while (x > 0) {
        sum += x % 10;
        x /= 10;
    }
    return sum;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    assert(sum_digits(0) == 0);
    assert(sum_digits(7) == 7);
    assert(sum_digits(1234) == 10);
    assert(sum_digits(4294967295u) == 57);
    assert(sum_digits(1000) == 1);
    puts("digits ok");
    return 0;
}
