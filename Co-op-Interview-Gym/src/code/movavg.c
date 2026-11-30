// ---8<--- solution
#include <stdint.h>

#define WINDOW 4

typedef struct {
    int32_t  buf[WINDOW];
    int32_t  sum;      /* running sum of what's in buf */
    unsigned idx;      /* oldest sample, next to overwrite */
    unsigned filled;   /* samples seen so far, up to WINDOW */
} movavg_t;

void ma_init(movavg_t *m) {
    for (unsigned i = 0; i < WINDOW; i++) m->buf[i] = 0;
    m->sum = 0; m->idx = 0; m->filled = 0;
}

/* O(1) per sample: subtract the sample falling out, add the new one. */
int32_t ma_update(movavg_t *m, int32_t sample) {
    m->sum -= m->buf[m->idx];
    m->buf[m->idx] = sample;
    m->sum += sample;
    m->idx = (m->idx + 1) % WINDOW;
    if (m->filled < WINDOW) m->filled++;
    return m->sum / (int32_t)m->filled;   /* average of what we have so far */
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    movavg_t m; ma_init(&m);
    assert(ma_update(&m, 10) == 10);
    assert(ma_update(&m, 20) == 15);
    assert(ma_update(&m, 30) == 20);
    assert(ma_update(&m, 40) == 25);
    assert(ma_update(&m, 50) == 35);    /* window is 20,30,40,50 */
    assert(ma_update(&m, -50) == 17);   /* 30+40+50-50 = 70 -> 17 (truncates) */
    puts("movavg ok");
    return 0;
}
