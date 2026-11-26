using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace OpsBoard.Api.Data;

/// <summary>Creates demo users and a year of realistic sample data on first run.</summary>
public static class Seed
{
    public static async Task RunAsync(AppDbContext db, IConfiguration config)
    {
        if (await db.Users.AnyAsync()) return;

        var hasher = new PasswordHasher<AppUser>();
        var demoPassword = config["Demo:Password"] ?? "demo1234";
        foreach (var (email, name, role) in new[] { ("admin@opsboard.app", "Alex Morgan", "Admin"), ("viewer@opsboard.app", "Sam Lee", "Viewer") })
        {
            var u = new AppUser { Email = email, Name = name, Role = role };
            u.PasswordHash = hasher.HashPassword(u, demoPassword);
            db.Users.Add(u);
        }

        var rnd = new Random(42);
        T Pick<T>(IReadOnlyList<T> xs) => xs[rnd.Next(xs.Count)];
        int Between(int min, int max) => rnd.Next(min, max + 1);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        string[] first = ["Olivia", "Liam", "Emma", "Noah", "Ava", "Ethan", "Sophia", "Mason", "Mia", "Lucas", "Amelia", "Arjun", "Priya", "Daniel", "Chloe", "Omar"];
        string[] last = ["Carter", "Nguyen", "Patel", "Schmidt", "Rossi", "Kim", "Walker", "Fischer", "Silva", "Brooks", "Moreau", "Sharma"];
        string[] companies = ["Northwind Studio", "Bluepeak Dental", "Greenleaf Cafe", "Harbor Logistics", "Summit Fitness", "Brightside Media", "Oakline Interiors", "Pixelcraft Labs", "Riverbend Clinic", "Sterling Legal", "Maple & Co Bakery", "Nova Retail", "Clearwater Realty", "Atlas Engineering", "Juniper Salon", "Quartz Analytics"];
        string[] cities = ["Austin", "Toronto", "London", "Berlin", "Sydney", "Dublin", "Seattle", "Amsterdam", "Singapore", "Denver"];

        var clients = companies.Select(company =>
        {
            var f = Pick(first);
            return new Client
            {
                Name = $"{f} {Pick(last)}",
                Company = company,
                Email = $"{f.ToLowerInvariant()}@{new string(company.ToLowerInvariant().Where(char.IsLetter).ToArray())}.com",
                Phone = $"+1 555 {Between(100, 999)} {Between(1000, 9999)}",
                City = Pick(cities),
                CreatedAt = today.AddDays(-Between(60, 420)),
            };
        }).ToList();
        db.Clients.AddRange(clients);

        (string Name, string Category, decimal Price)[] catalog =
        [
            ("Wireless Barcode Scanner", "Hardware", 89), ("Thermal Receipt Printer", "Hardware", 149), ("POS Touch Terminal 15\"", "Hardware", 629),
            ("Cash Drawer Steel", "Hardware", 119), ("Label Roll 58mm (x10)", "Supplies", 24), ("Receipt Paper 80mm (x20)", "Supplies", 32),
            ("Card Reader Mini", "Hardware", 59), ("Shelf Price Tags (x500)", "Supplies", 18), ("Inventory App License (1 yr)", "Software", 240),
            ("Cloud Backup Plan (1 yr)", "Software", 120), ("Setup & Training (2 h)", "Services", 150), ("Priority Support (1 yr)", "Services", 300),
            ("Tablet Stand Swivel", "Accessories", 45), ("USB-C Hub 7-in-1", "Accessories", 39),
        ];
        int[] lowStock = [1, 5, 6, 13];
        var products = catalog.Select((c, i) =>
        {
            var stocked = c.Category is not ("Software" or "Services");
            var reorder = stocked ? Between(5, 20) : 0;
            return new Product
            {
                Sku = $"{c.Category[..3].ToUpperInvariant()}-{1001 + i}",
                Name = c.Name,
                Category = c.Category,
                Price = c.Price,
                Cost = Math.Round(c.Price * (0.45m + (decimal)rnd.NextDouble() * 0.2m)),
                ReorderLevel = reorder,
                Stock = !stocked ? 999 : i == 6 ? 0 : lowStock.Contains(i) ? Between(1, reorder) : Between(reorder + 10, 160),
            };
        }).ToList();
        db.Products.AddRange(products);

        string[] services = ["Website maintenance", "Custom report development", "API integration", "UI/UX design sprint", "Hosting & monitoring", "Data migration", "Consulting (hours)", "Mobile app updates"];
        decimal[] rates = [75, 90, 120, 150, 250, 400];
        var invoices = new List<Invoice>();
        for (var m = 11; m >= 0; m--)
        {
            var monthStart = new DateOnly(today.Year, today.Month, 1).AddMonths(-m);
            var count = Between(5, 9) + (11 - m > 6 ? 2 : 0);
            for (var k = 0; k < count; k++)
            {
                var issue = monthStart.AddDays(Between(0, 27));
                if (issue > today) continue;
                var age = today.DayNumber - issue.DayNumber;
                var status = age > 45 ? (rnd.NextDouble() < 0.93 ? InvoiceStatus.Paid : InvoiceStatus.Overdue)
                    : age > 30 ? (rnd.NextDouble() < 0.6 ? InvoiceStatus.Paid : InvoiceStatus.Overdue)
                    : rnd.NextDouble() < 0.15 ? InvoiceStatus.Draft : rnd.NextDouble() < 0.5 ? InvoiceStatus.Paid : InvoiceStatus.Sent;
                invoices.Add(new Invoice
                {
                    Number = "",
                    ClientId = Pick(clients).Id,
                    IssueDate = issue,
                    DueDate = issue.AddDays(30),
                    Status = status,
                    TaxRate = 0.1m,
                    PaidDate = status == InvoiceStatus.Paid ? issue.AddDays(Between(3, Math.Max(4, Math.Min(30, age)))) : null,
                    Lines = Enumerable.Range(0, Between(1, 3)).Select(_ => new InvoiceLine { Description = Pick(services), Quantity = Between(1, 10), UnitPrice = Pick(rates) }).ToList(),
                });
            }
        }
        var n = 1040;
        foreach (var inv in invoices.OrderBy(i => i.IssueDate)) inv.Number = $"INV-{n++}";
        db.Invoices.AddRange(invoices);

        var stockItems = products.Where(p => p.ReorderLevel > 0).ToList();
        var orderNo = 5200;
        for (var d = 360; d >= 0; d -= Between(2, 5))
        {
            var status = d > 10 ? OrderStatus.Delivered : d > 3 ? OrderStatus.Shipped : OrderStatus.Pending;
            if (rnd.NextDouble() < 0.06) status = OrderStatus.Cancelled;
            db.Orders.Add(new Order
            {
                Number = $"SO-{orderNo++}",
                ClientId = Pick(clients).Id,
                Date = today.AddDays(-d),
                Status = status,
                Lines = Enumerable.Range(0, Between(1, 3)).Select(_ =>
                {
                    var p = rnd.NextDouble() < 0.8 ? Pick(stockItems) : Pick(products);
                    return new OrderLine { ProductId = p.Id, Quantity = Between(1, 6), UnitPrice = p.Price };
                }).ToList(),
            });
        }

        await db.SaveChangesAsync();
    }
}
