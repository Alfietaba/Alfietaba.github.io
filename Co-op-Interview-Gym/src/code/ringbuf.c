// ---8<--- solution
#include <stdint.h>
#include <stdbool.h>

#define RB_SIZE 8

typedef struct {
    uint8_t  data[RB_SIZE];
    unsigned head;   /* next slot to write */
    unsigned tail;   /* next slot to read  */
    unsigned count;  /* items stored; avoids the full-vs-empty ambiguity */
} ring_t;

void rb_init(ring_t *rb) { rb->head = rb->tail = rb->count = 0; }

bool rb_push(ring_t *rb, uint8_t byte) {
    if (rb->count == RB_SIZE) return false;          /* full: drop, don't overwrite */
    rb->data[rb->head] = byte;
    rb->head = (rb->head + 1) % RB_SIZE;
    rb->count++;
    return true;
}

bool rb_pop(ring_t *rb, uint8_t *out) {
    if (rb->count == 0) return false;                /* empty */
    *out = rb->data[rb->tail];
    rb->tail = (rb->tail + 1) % RB_SIZE;
    rb->count--;
    return true;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    ring_t rb; rb_init(&rb);
    uint8_t v;
    assert(!rb_pop(&rb, &v));
    for (int i = 0; i < RB_SIZE; i++) assert(rb_push(&rb, (uint8_t)i));
    assert(!rb_push(&rb, 99));
    assert(rb_pop(&rb, &v) && v == 0);
    assert(rb_push(&rb, 42));                        /* wraps around */
    for (int i = 1; i < RB_SIZE; i++) { assert(rb_pop(&rb, &v) && v == i); }
    assert(rb_pop(&rb, &v) && v == 42);
    assert(!rb_pop(&rb, &v));
    puts("ringbuf ok");
    return 0;
}
