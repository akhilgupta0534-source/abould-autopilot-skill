# Campus Canteen Pre-Order — Product Requirement Document

## Roles
- **Student**: browses menu, adds items to cart, places pre-order, tracks order status.
- **Canteen Staff (Admin)**: views incoming order queue, updates order status (`pending` -> `preparing` -> `ready` -> `picked_up`), manages daily menu availability.

## Requirements
- **R1**: Student authentication (sign up, sign in, sign out) using campus email + password with role separation (`student` vs `staff`).
- **R2**: Menu listing screen showing available food items with category filter (`All`, `Snacks`, `Meals`, `Beverages`), price in INR, prep time, and availability badge.
- **R3**: Cart management: add/remove items, update quantities, view itemized subtotal and pickup slot selector, empty-cart state.
- **R4**: Checkout and test-mode pre-order placement creating an order with pickup token number and initial status `pending`.
- **R5**: Order list & status tracker for students, filterable by status (`all`, `pending`, `preparing`, `ready`, `picked_up`) and date, showing live status timeline.
- **R6**: Canteen admin board showing overview metrics (today's orders, pending count, revenue) and live order queue with one-click status transitions (`preparing`, `ready`, `picked_up`).
- **R7**: Canteen admin menu toggle to mark items available/sold-out or add a new daily item.
- **R8**: Local health check endpoint (`GET /api/health`) and clean database seed with demo student + staff accounts and 8 sample menu items.
