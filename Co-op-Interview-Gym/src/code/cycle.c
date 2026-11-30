// ---8<--- solution
#include <stdbool.h>
#include <stddef.h>

typedef struct node { int val; struct node *next; } node_t;

/* Floyd: slow moves 1 step, fast moves 2. If there's a loop, fast laps
   slow and they meet; if not, fast hits NULL. O(n) time, O(1) memory. */
bool has_cycle(const node_t *head) {
    const node_t *slow = head, *fast = head;
    while (fast && fast->next) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) return true;
    }
    return false;
}
// ---8<--- tests
#include <assert.h>
#include <stdio.h>
int main(void) {
    node_t n[5];
    for (int i = 0; i < 5; i++) { n[i].val = i; n[i].next = (i < 4) ? &n[i + 1] : NULL; }
    assert(!has_cycle(&n[0]));
    assert(!has_cycle(NULL));
    n[4].next = &n[2];  assert(has_cycle(&n[0]));
    n[0].next = &n[0];  assert(has_cycle(&n[0]));
    node_t one = {1, NULL}; assert(!has_cycle(&one));
    puts("cycle ok");
    return 0;
}
