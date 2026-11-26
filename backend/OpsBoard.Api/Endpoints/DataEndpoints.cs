using Microsoft.EntityFrameworkCore;
using OpsBoard.Api.Data;

namespace OpsBoard.Api.Endpoints;

public record ClientInput(string Name, string Company, string Email, string Phone, string City);
public record InvoiceInput(string ClientId, DateOnly IssueDate, DateOnly DueDate, InvoiceStatus Status, decimal TaxRate, List<InvoiceLine> Lines);
public record ProductInput(string Sku, string Name, string Category, decimal Price, decimal Cost, int Stock, int ReorderLevel);
public record OrderInput(string ClientId, DateOnly Date, List<OrderLine> Lines);
public record StatusInput<T>(T Status) where T : struct, Enum;
public record StockInput(int Delta);

public static class DataEndpoints
{
    public static void MapData(this IEndpointRouteBuilder app)
    {
        // Every route needs a signed-in user; writes need the Admin role.
        var api = app.MapGroup("/api").RequireAuthorization();

        // ---------- Clients ----------
        var clients = api.MapGroup("/clients").WithTags("Clients");
        clients.MapGet("/", (AppDbContext db) => db.Clients.AsNoTracking().OrderBy(c => c.Company).ToListAsync());

        clients.MapPost("/", async (ClientInput input, AppDbContext db) =>
        {
            if (Validate(input) is { } problem) return problem;
            var client = new Client { Name = input.Name.Trim(), Company = input.Company.Trim(), Email = input.Email.Trim(), Phone = input.Phone, City = input.City };
            db.Clients.Add(client);
            await db.SaveChangesAsync();
            return Results.Created($"/api/clients/{client.Id}", client);
        }).RequireAuthorization("Admin");

        clients.MapPut("/{id}", async (string id, ClientInput input, AppDbContext db) =>
        {
            if (Validate(input) is { } problem) return problem;
            var client = await db.Clients.FindAsync(id);
            if (client is null) return Results.NotFound();
            (client.Name, client.Company, client.Email, client.Phone, client.City) = (input.Name.Trim(), input.Company.Trim(), input.Email.Trim(), input.Phone, input.City);
            await db.SaveChangesAsync();
            return Results.Ok(client);
        }).RequireAuthorization("Admin");

        // ---------- Invoices ----------
        var invoices = api.MapGroup("/invoices").WithTags("Invoices");
        invoices.MapGet("/", async (AppDbContext db) =>
        {
            // Sent invoices past their due date become Overdue.
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            await db.Invoices.Where(i => i.Status == InvoiceStatus.Sent && i.DueDate < today)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.Status, InvoiceStatus.Overdue));
            return await db.Invoices.AsNoTracking().OrderByDescending(i => i.IssueDate).ThenByDescending(i => i.Number).ToListAsync();
        });

        invoices.MapPost("/", async (InvoiceInput input, AppDbContext db) =>
        {
            if (!await db.Clients.AnyAsync(c => c.Id == input.ClientId)) return Problem("Unknown client.");
            var lines = input.Lines.Where(l => !string.IsNullOrWhiteSpace(l.Description) && l.Quantity > 0 && l.UnitPrice > 0).ToList();
            if (lines.Count == 0) return Problem("Add at least one line with a description, quantity and rate.");
            if (input.Status is not (InvoiceStatus.Draft or InvoiceStatus.Sent)) return Problem("New invoices must be Draft or Sent.");

            var invoice = new Invoice
            {
                Number = await NextNumber(db.Invoices.Select(i => i.Number), "INV", 1040),
                ClientId = input.ClientId,
                IssueDate = input.IssueDate,
                DueDate = input.DueDate,
                Status = input.Status,
                TaxRate = Math.Clamp(input.TaxRate, 0, 0.5m),
                Lines = lines,
            };
            db.Invoices.Add(invoice);
            await db.SaveChangesAsync();
            return Results.Created($"/api/invoices/{invoice.Id}", invoice);
        }).RequireAuthorization("Admin");

        invoices.MapPut("/{id}/status", async (string id, StatusInput<InvoiceStatus> input, AppDbContext db) =>
        {
            var invoice = await db.Invoices.FindAsync(id);
            if (invoice is null) return Results.NotFound();
            invoice.Status = input.Status;
            invoice.PaidDate = input.Status == InvoiceStatus.Paid ? DateOnly.FromDateTime(DateTime.UtcNow) : null;
            await db.SaveChangesAsync();
            return Results.Ok(invoice);
        }).RequireAuthorization("Admin");

        // ---------- Products ----------
        var products = api.MapGroup("/products").WithTags("Products");
        products.MapGet("/", (AppDbContext db) => db.Products.AsNoTracking().OrderBy(p => p.Name).ToListAsync());

        products.MapPost("/", async (ProductInput input, AppDbContext db) =>
        {
            if (Validate(input) is { } problem) return problem;
            if (await db.Products.AnyAsync(p => p.Sku == input.Sku)) return Problem($"SKU {input.Sku} already exists.");
            var product = new Product { Sku = input.Sku.Trim(), Name = input.Name.Trim(), Category = input.Category, Price = input.Price, Cost = input.Cost, Stock = Math.Max(0, input.Stock), ReorderLevel = Math.Max(0, input.ReorderLevel) };
            db.Products.Add(product);
            await db.SaveChangesAsync();
            return Results.Created($"/api/products/{product.Id}", product);
        }).RequireAuthorization("Admin");

        products.MapPut("/{id}", async (string id, ProductInput input, AppDbContext db) =>
        {
            if (Validate(input) is { } problem) return problem;
            var product = await db.Products.FindAsync(id);
            if (product is null) return Results.NotFound();
            // Stock is changed only through /stock and orders, never by editing the product.
            (product.Sku, product.Name, product.Category, product.Price, product.Cost, product.ReorderLevel) = (input.Sku.Trim(), input.Name.Trim(), input.Category, input.Price, input.Cost, Math.Max(0, input.ReorderLevel));
            await db.SaveChangesAsync();
            return Results.Ok(product);
        }).RequireAuthorization("Admin");

        products.MapPut("/{id}/stock", async (string id, StockInput input, AppDbContext db) =>
        {
            var product = await db.Products.FindAsync(id);
            if (product is null) return Results.NotFound();
            product.Stock = Math.Max(0, product.Stock + input.Delta);
            await db.SaveChangesAsync();
            return Results.Ok(product);
        }).RequireAuthorization("Admin");

        // ---------- Orders ----------
        var orders = api.MapGroup("/orders").WithTags("Orders");
        orders.MapGet("/", (AppDbContext db) => db.Orders.AsNoTracking().OrderByDescending(o => o.Date).ThenByDescending(o => o.Number).ToListAsync());

        orders.MapPost("/", async (OrderInput input, AppDbContext db) =>
        {
            if (!await db.Clients.AnyAsync(c => c.Id == input.ClientId)) return Problem("Unknown customer.");
            var lines = input.Lines.Where(l => l.Quantity > 0).ToList();
            if (lines.Count == 0) return Problem("Add at least one product.");

            var ids = lines.Select(l => l.ProductId).Distinct().ToList();
            var stock = await db.Products.Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id);
            foreach (var group in lines.GroupBy(l => l.ProductId))
            {
                if (!stock.TryGetValue(group.Key, out var p)) return Problem("Unknown product.");
                var qty = group.Sum(l => l.Quantity);
                if (p.ReorderLevel > 0 && p.Stock < qty) return Problem($"Not enough stock for {p.Name} (only {p.Stock} left)");
                if (p.ReorderLevel > 0) p.Stock -= qty;
            }
            // Price always comes from the catalogue, never from the client.
            foreach (var l in lines) l.UnitPrice = stock[l.ProductId].Price;

            var order = new Order { Number = await NextNumber(db.Orders.Select(o => o.Number), "SO", 5200), ClientId = input.ClientId, Date = input.Date, Status = OrderStatus.Pending, Lines = lines };
            db.Orders.Add(order);
            try
            {
                await db.SaveChangesAsync(); // RowVersion check: fails if another order changed the same stock meanwhile
            }
            catch (DbUpdateConcurrencyException)
            {
                return Results.Conflict("Stock changed while placing the order. Please try again.");
            }
            return Results.Created($"/api/orders/{order.Id}", order);
        }).RequireAuthorization("Admin");

        orders.MapPut("/{id}/status", async (string id, StatusInput<OrderStatus> input, AppDbContext db) =>
        {
            var order = await db.Orders.FindAsync(id);
            if (order is null) return Results.NotFound();
            if (input.Status == OrderStatus.Cancelled && order.Status != OrderStatus.Cancelled)
            {
                var ids = order.Lines.Select(l => l.ProductId).ToList();
                var products = await db.Products.Where(p => ids.Contains(p.Id) && p.ReorderLevel > 0).ToDictionaryAsync(p => p.Id);
                foreach (var l in order.Lines)
                    if (products.TryGetValue(l.ProductId, out var p)) p.Stock += l.Quantity; // return stock
            }
            order.Status = input.Status;
            await db.SaveChangesAsync();
            return Results.Ok(order);
        }).RequireAuthorization("Admin");
    }

    private static IResult Problem(string message) => Results.BadRequest(message);

    private static IResult? Validate(ClientInput c) =>
        string.IsNullOrWhiteSpace(c.Company) || string.IsNullOrWhiteSpace(c.Name) ? Problem("Company and contact name are required.")
        : !c.Email.Contains('@') ? Problem("Enter a valid email address.")
        : null;

    private static IResult? Validate(ProductInput p) =>
        string.IsNullOrWhiteSpace(p.Name) || string.IsNullOrWhiteSpace(p.Sku) ? Problem("Name and SKU are required.")
        : p.Price <= 0 || p.Cost < 0 ? Problem("Price must be above zero.")
        : null;

    private static async Task<string> NextNumber(IQueryable<string> numbers, string prefix, int start)
    {
        var all = await numbers.ToListAsync();
        var max = all.Select(n => int.TryParse(n.Split('-').Last(), out var v) ? v : 0).DefaultIfEmpty(start - 1).Max();
        return $"{prefix}-{max + 1}";
    }
}
