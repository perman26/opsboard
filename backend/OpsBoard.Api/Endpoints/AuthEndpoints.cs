using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using OpsBoard.Api.Data;

namespace OpsBoard.Api.Endpoints;

public record LoginRequest(string Email, string Password);
public record UserDto(string Name, string Email, string Role);
public record LoginResponse(string Token, UserDto User);

public static class AuthEndpoints
{
    public static void MapAuth(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/auth/login", async (LoginRequest req, AppDbContext db, JwtSettings jwt) =>
        {
            var email = (req.Email ?? "").Trim().ToLowerInvariant();
            var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email);
            var ok = user is not null &&
                new PasswordHasher<AppUser>().VerifyHashedPassword(user, user.PasswordHash, req.Password ?? "") != PasswordVerificationResult.Failed;
            if (!ok) return Results.Json("Invalid email or password.", statusCode: StatusCodes.Status401Unauthorized);

            var token = new JwtSecurityToken(
                issuer: jwt.Issuer,
                audience: jwt.Issuer,
                claims:
                [
                    new Claim(JwtRegisteredClaimNames.Sub, user!.Id.ToString()),
                    new Claim(JwtRegisteredClaimNames.Email, user.Email),
                    new Claim(ClaimTypes.Name, user.Name),
                    new Claim(ClaimTypes.Role, user.Role),
                ],
                expires: DateTime.UtcNow.AddHours(8),
                signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)), SecurityAlgorithms.HmacSha256));

            return Results.Ok(new LoginResponse(new JwtSecurityTokenHandler().WriteToken(token), new UserDto(user.Name, user.Email, user.Role)));
        })
        .AllowAnonymous()
        .WithTags("Auth");
    }
}

public record JwtSettings(string Key, string Issuer);
