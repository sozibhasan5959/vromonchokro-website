// Plain data about tasks, used by the pages and the server.
/** Which part of the office a piece of work belongs to. */
export const TASK_AREAS: Record<string, string> = {
  sales: 'Sales & calls', bookings: 'Bookings', payments: 'Payments & accounts', support: 'Customer support', tours: 'Tour operation', visa: 'Visa', website: 'Website & content', marketing: 'Marketing & social media', office: 'Office & admin',
};
export const TASK_STATUS_LABEL: Record<string, string> = { todo: 'To do', in_progress: 'In progress', review: 'Handed in', done: 'Done', cancelled: 'Cancelled' };
/** Not finished yet; handed-in work still waits for a check. */
export const OPEN_TASK = ['todo', 'in_progress', 'review'];
