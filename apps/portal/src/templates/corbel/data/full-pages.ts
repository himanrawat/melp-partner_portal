import { FullView } from "./navigation";

export const FULL: Record<FullView, string[]> = {
  products: [
    "A strip of catalogue figures: stock value at cost, low stock, out of stock and average margin.",
    "Every product as a card or a table row, with search by name or SKU, category and status filters and five sorts.",
    "A product opens a side sheet with its numbers, a stock stepper, a 30-day sales line and its status.",
    "Stock meters show how many days of cover are left at the last 30 days' pace.",
  ],
  customers: [
    "A segment row, All, VIP, Wholesale, New and Subscribers, that also drives the four figures above the table.",
    "Customers, new this month, repeat rate and average lifetime value for the chosen segment.",
    "A table with search by name, email or city, ten sorts, CSV export and Add customer.",
    "A profile for each customer: about, monthly spend, order history, a private note and their conversations.",
  ],
  feedback: [
    "A form with Idea, Problem or Praise, a 1–5 star rating, the area, a message with a live count and an optional screenshot.",
    "Send wakes up once a rating, an area and ten characters are in, then a thank-you check draws itself.",
    "Your feedback lists each note you sent as In review, Planned or Shipped.",
    "Top requests from other shops, which you can upvote.",
  ],
  messages: [
    "Three panes on a wide screen: the inbox, the conversation and the customer.",
    "Threads from website chat, email and Instagram, filtered by all, unread or done.",
    "Quick replies, stars, tags and mark as unread, and the customer types back after you send.",
    "The customer pane shows their contact details, a note and their recent orders.",
  ],
  email: [
    "Subscribers, average open rate, average click rate and email revenue over 30 days.",
    "Newsletter campaigns filtered by Sent, Scheduled and Drafts, with search and New campaign.",
    "A campaign opens a sheet with a rendered preview of the email and its results as two rings.",
    "Drafts can be edited, scheduled, sent or deleted, and any campaign duplicated or test-sent.",
  ],
  analytics: [
    "Revenue, orders, average order value, conversion and returning customers against the period before.",
    "Ranges of 7, 30 and 90 days or 12 months, for all channels, online or in store.",
    "Revenue over time, online vs in store, the conversion funnel and traffic sources.",
    "When people buy, by weekday and hour, and the top products.",
  ],
  automations: [
    "Active automations, runs in 30 days, revenue influenced and conversions at a glance.",
    "A card per automation with an on/off switch, a mini flow preview, runs, conversion and when it was edited.",
    "A builder for each flow: a node graph of triggers, waits, emails, conditions, tags and tasks, edited in place.",
    "Templates to start from, such as Post-purchase thank-you and Win-back after 90 days.",
  ],
  integrations: [
    "A header that counts the connected apps, with a meter and a row of their tiles.",
    "Twelve apps for payments, point of sale, shipping, accounting, marketing and support, with category chips and search.",
    "Connect lists the permissions an app needs, syncs it and flips its card to Connected.",
    "Manage syncs an app now or disconnects it.",
  ],
  workspace: [
    "A board per project, such as Spring Launch and Retail Plan, with its brief, due date and a ring for the share of cards done.",
    "Four columns, To do, In progress, Review and Done: drag cards between them, or move them from a card's menu with the keyboard.",
    "Each card shows its tag, assignee, checklist progress, comments and a due date that turns amber when close and red when late.",
    "Show one teammate's cards, add a card to any column, and open a card to tick off its checklist.",
  ],
  help: [
    "One search box filters the articles and the FAQ as you type, with the matches marked.",
    "Six topic cards, from Getting started to Integrations, and a frequently asked questions accordion.",
    "Contact support and the system status with 90-day uptime bars.",
    "Each article is a readable page with steps, a tip, Was this helpful? and related articles.",
  ],
};
