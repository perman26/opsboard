using System.Text.Json.Serialization;

namespace OpsBoard.Api.Data;

public enum InvoiceStatus { Draft, Sent, Paid, Overdue }
public enum OrderStatus { Pending, Shipped, Delivered, Cancelled }

public class AppUser
{
    public int Id { get; set; }
    public required string Email { get; set; }
    public required string Name { get; set; }
    public required string Role { get; set; } // "Admin" | "Viewer"
    public string PasswordHash { get; set; } = "";
}

public class Client
{
    public string Id { get; set; } = NewId("c");
    public required string Name { get; set; }
    public required string Company { get; set; }
    public required string Email { get; set; }
    public string Phone { get; set; } = "";
    public string City { get; set; } = "";
    public DateOnly CreatedAt { get; set; } = DateOnly.FromDateTime(DateTime.UtcNow);

    public static string NewId(string prefix) => $"{prefix}{Guid.NewGuid():N}"[..16];
}

public class InvoiceLine
{
    public required string Description { get; set; }
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
}

public class Invoice
{
    public string Id { get; set; } = Client.NewId("i");
    public required string Number { get; set; }
    public required string ClientId { get; set; }
    public DateOnly IssueDate { get; set; }
    public DateOnly DueDate { get; set; }
    public InvoiceStatus Status { get; set; }
    public decimal TaxRate { get; set; }
    public DateOnly? PaidDate { get; set; }
    public List<InvoiceLine> Lines { get; set; } = [];
}

public class Product
{
    public string Id { get; set; } = Client.NewId("p");
    public required string Sku { get; set; }
    public required string Name { get; set; }
    public required string Category { get; set; }
    public decimal Price { get; set; }
    public decimal Cost { get; set; }
    public int Stock { get; set; }
    /// <summary>0 = not a stocked item (software, services).</summary>
    public int ReorderLevel { get; set; }

    /// <summary>Optimistic concurrency token so two orders can't oversell the same stock.</summary>
    [JsonIgnore]
    public byte[] RowVersion { get; set; } = [];
}

public class OrderLine
{
    public required string ProductId { get; set; }
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
}

public class Order
{
    public string Id { get; set; } = Client.NewId("o");
    public required string Number { get; set; }
    public required string ClientId { get; set; }
    public DateOnly Date { get; set; }
    public OrderStatus Status { get; set; }
    public List<OrderLine> Lines { get; set; } = [];
}
